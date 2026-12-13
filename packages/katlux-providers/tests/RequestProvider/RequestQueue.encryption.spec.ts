import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { RequestQueue } from '#providers/RequestProvider/RequestQueue'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { EQueueStorage } from '#providers/types'
import { QueueStorageFactory } from '#providers/RequestProvider/QueueStorageFactory'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import {
	type MockIDBDatabase,
	setupRequestQueueEncryptionEnv,
	teardownRequestQueueEncryptionEnv
} from '#providers/RequestProvider/RequestQueue.encryption.fixtures'

describe('C1: Request Queue × Encryption Integration Tests (TASK-025)', () => {
	const secretKey = 'super-secret-key-32-chars-long!!'
	let mockDb: MockIDBDatabase | null = null

	beforeEach(() => {
		mockDb = setupRequestQueueEncryptionEnv()
	})

	afterEach(() => {
		teardownRequestQueueEncryptionEnv()
	})

	it('locks in that key material is never persisted to queue storage', async () => {
		const rp = new RequestProvider()
		rp.setQueue(true)
		rp.setEncryption({
			enabled: true,
			key: secretKey,
			algorithm: 'AES-GCM'
		})

		await rp.registerRequest('/api/patients', {
			method: 'POST',
			body: { ssn: '000-11-2222', name: 'Alice' }
		})

		const adapter = QueueStorageFactory.getAdapter(EQueueStorage.Memory)
		const saved = await adapter.loadQueue()
		const serialized = JSON.stringify(saved)

		// Key material, secret strings, and internal config fields must never be stored
		expect(serialized).not.toContain(secretKey)
		expect(serialized).not.toContain('super-secret')
		expect(serialized).not.toContain('privateKey')
		expect(serialized).not.toContain('recipientPrivateKey')
		// The serialized queue envelope stores the encrypted body, not encryption configuration
		expect(saved[0].options).toBeDefined()
		expect((saved[0].options as any).encryption).toBeUndefined()
		expect(serialized).not.toContain('"encryption":')
	})

	it.each([
		EQueueStorage.Memory,
		EQueueStorage.LocalStorage,
		EQueueStorage.IndexedDB
	])('verifies absolute PII-absence across all storage backends (%s)', async (backend) => {
		RequestQueue.setStorageBackend(backend)

		const rp = new RequestProvider()
		rp.setQueue(true)
		rp.setEncryption({
			enabled: true,
			key: secretKey
		})

		const piiPayload = {
			patientName: 'Jane Private Doe',
			ssn: '987-65-4321',
			medicalRecord: 'Classified Medical Record 404'
		}

		await rp.registerRequest('/api/patients/records', {
			method: 'POST',
			body: piiPayload
		})

		// 1. Check in-memory queue representation
		const queue = RequestQueue.getQueue()
		expect(queue).toHaveLength(1)
		expect((queue[0].options.body as { __encrypted?: boolean }).__encrypted).toBe(true)

		// 2. Check storage layer directly
		if (backend === EQueueStorage.Memory) {
			const adapter = QueueStorageFactory.getAdapter(EQueueStorage.Memory)
			const raw = JSON.stringify(await adapter.loadQueue())
			expect(raw).not.toContain('Jane Private Doe')
			expect(raw).not.toContain('987-65-4321')
			expect(raw).not.toContain('Classified Medical Record 404')
		} else if (backend === EQueueStorage.LocalStorage) {
			const rawLs = localStorage.getItem('katlux:queue')
			expect(rawLs).not.toBeNull()
			expect(rawLs).not.toContain('Jane Private Doe')
			expect(rawLs).not.toContain('987-65-4321')
			expect(rawLs).not.toContain('Classified Medical Record 404')
		} else if (backend === EQueueStorage.IndexedDB) {
			const store = mockDb?.stores.get('queue')
			const rawIdb = JSON.stringify(store?.data.get('katlux_queue') || [])
			expect(rawIdb).not.toContain('Jane Private Doe')
			expect(rawIdb).not.toContain('987-65-4321')
			expect(rawIdb).not.toContain('Classified Medical Record 404')
		}
	})

	it('performs receiver-side round-trip decrypt on captured flushed ciphertext', async () => {
		let flushedPayload: any = null
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			flushedPayload = opts.body
			return Promise.resolve({ ok: true })
		})
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider()
		rp.setQueue(true)
		rp.setEncryption({
			enabled: true,
			key: secretKey
		})

		const originalData = { patientId: 'P-99', condition: 'Hypertension', notes: 'Stable' }
		await rp.registerRequest('/api/clinical/update', {
			method: 'POST',
			body: originalData
		})

		await RequestQueue.flushAll()
		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(flushedPayload).toBeDefined()
		expect(flushedPayload.__encrypted).toBe(true)

		// Receiver decrypts with the matching key and request context
		const receiverCipher = new CWebCryptoEncryptionProvider(secretKey)
		const decrypted = await receiverCipher.decrypt(flushedPayload, {
			url: '/api/clinical/update',
			method: 'POST'
		})
		expect(decrypted).toEqual(originalData)
	})

	it('enforces AAD replay protection on request context (BUG-015 resolved)', async () => {
		let flushedPayload: any = null
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			flushedPayload = opts.body
			return Promise.resolve({ ok: true })
		})
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider()
		rp.setQueue(true)
		rp.setEncryption({
			enabled: true,
			key: secretKey,
			bindRequestContextAad: true
		})

		await rp.registerRequest('/api/transfer-funds', {
			method: 'POST',
			body: { amount: 50000, recipient: 'Account-777' }
		})

		await RequestQueue.flushAll()
		const receiverCipher = new CWebCryptoEncryptionProvider(secretKey)

		// Outbound request bodies bind URL + method to AAD (BUG-015 resolved).
		// Consequently, decrypting with a mismatched URL or method rejects with authentication error.
		await expect(
			receiverCipher.decrypt(flushedPayload, {
				url: '/api/transfer-funds/other',
				method: 'POST',
				bindRequestContextAad: true
			})
		).rejects.toThrow()

		await expect(
			receiverCipher.decrypt(flushedPayload, {
				url: '/api/transfer-funds',
				method: 'PUT',
				bindRequestContextAad: true
			})
		).rejects.toThrow()

		// Decrypting with matching URL and method succeeds
		const validDecrypted = await receiverCipher.decrypt(flushedPayload, {
			url: '/api/transfer-funds',
			method: 'POST',
			bindRequestContextAad: true
		})
		expect(validDecrypted).toEqual({ amount: 50000, recipient: 'Account-777' })
	})

	it('allows opting out of request context AAD binding via bindRequestContextAad: false', async () => {
		let flushedPayload: any = null
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			flushedPayload = opts.body
			return Promise.resolve({ ok: true })
		})
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider()
		rp.setQueue(true)
		rp.setEncryption({
			enabled: true,
			key: secretKey,
			bindRequestContextAad: false
		})

		await rp.registerRequest('/api/transfer-funds', {
			method: 'POST',
			body: { amount: 50000, recipient: 'Account-777' }
		})

		await RequestQueue.flushAll()
		const receiverCipher = new CWebCryptoEncryptionProvider(secretKey)

		// Since bindRequestContextAad is disabled, decrypting without context or with different context succeeds
		const decryptedWithoutContext = await receiverCipher.decrypt(flushedPayload)
		expect(decryptedWithoutContext).toEqual({ amount: 50000, recipient: 'Account-777' })
	})

	it('supports backwards compatibility for legacy unbound envelopes without AAD', async () => {
		const rawCipher = new CWebCryptoEncryptionProvider(secretKey)
		// Encrypt an unbound legacy envelope without AAD
		const legacyPayload = await rawCipher.encryptValue(
			{ legacyData: 'legacy-123' },
			{ bindRequestContextAad: false }
		)
		expect(legacyPayload.aad).toBeUndefined()

		// Receiver decrypts passing request context: rejects by default without allowUnboundAadFallback
		await expect(
			rawCipher.decrypt(legacyPayload, {
				url: '/api/legacy-endpoint',
				method: 'POST',
				bindRequestContextAad: true
			})
		).rejects.toThrow()

		// Explicit allowUnboundAadFallback: true permits legacy unbound envelopes in non-strict mode
		const decrypted = await rawCipher.decrypt(legacyPayload, {
			url: '/api/legacy-endpoint',
			method: 'POST',
			bindRequestContextAad: true,
			allowUnboundAadFallback: true
		})
		expect(decrypted).toEqual({ legacyData: 'legacy-123' })
	})

	it('NodeCrypto provider enforces request context AAD replay protection and backwards compatibility', async () => {
		const nodeSecret = 'node-secret-32-chars-long-secure!'
		const nodeCipher = new CNodeCryptoEncryptionProvider(nodeSecret)

		// 1. Encrypt with request context
		const boundPayload = await nodeCipher.encryptValue(
			{ action: 'audit-log', recordId: 999 },
			{ url: '/api/node-audit', method: 'POST', bindRequestContextAad: true }
		)
		expect(boundPayload.aad).toBe(true)

		// Wrong URL rejects
		await expect(
			nodeCipher.decrypt(boundPayload, { url: '/api/tampered-url', method: 'POST', bindRequestContextAad: true })
		).rejects.toThrow()

		// Wrong method rejects
		await expect(
			nodeCipher.decrypt(boundPayload, { url: '/api/node-audit', method: 'GET', bindRequestContextAad: true })
		).rejects.toThrow()

		// Correct context succeeds
		const validNode = await nodeCipher.decrypt(boundPayload, {
			url: '/api/node-audit',
			method: 'POST',
			bindRequestContextAad: true
		})
		expect(validNode).toEqual({ action: 'audit-log', recordId: 999 })

		// 2. Unbound legacy payload fallback
		const unboundPayload = await nodeCipher.encryptValue(
			{ action: 'legacy-audit' },
			{ bindRequestContextAad: false }
		)
		expect(unboundPayload.aad).toBeUndefined()

		await expect(
			nodeCipher.decrypt(unboundPayload, {
				url: '/api/node-audit',
				method: 'POST',
				bindRequestContextAad: true
			})
		).rejects.toThrow()

		const legacyDecrypted = await nodeCipher.decrypt(unboundPayload, {
			url: '/api/node-audit',
			method: 'POST',
			bindRequestContextAad: true,
			allowUnboundAadFallback: true
		})
		expect(legacyDecrypted).toEqual({ action: 'legacy-audit' })
	})

	it('enforces AAD authentication when explicit aad option is provided to encryption', async () => {
		let flushedPayload: any = null
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			flushedPayload = opts.body
			return Promise.resolve({ ok: true })
		})
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider()
		rp.setQueue(true)
		rp.setEncryption({
			enabled: true,
			key: secretKey,
			aad: 'tenant-42:req:/api/transfer-funds'
		})

		await rp.registerRequest('/api/transfer-funds', {
			method: 'POST',
			body: { amount: 50000, recipient: 'Account-777' }
		})

		await RequestQueue.flushAll()
		const receiverCipher = new CWebCryptoEncryptionProvider(secretKey)

		// Decrypt with correct AAD succeeds
		const decrypted = await receiverCipher.decrypt(flushedPayload, {
			aad: 'tenant-42:req:/api/transfer-funds'
		})
		expect(decrypted).toEqual({ amount: 50000, recipient: 'Account-777' })

		// Decrypt with mismatched AAD rejects
		await expect(
			receiverCipher.decrypt(flushedPayload, {
				aad: 'tenant-99:req:/api/transfer-funds'
			})
		).rejects.toThrow()
	})

	it('ensures dead-letter retains ciphertext and lastError never leaks plaintext body', async () => {
		const mockFetch = vi.fn().mockRejectedValue({
			status: 400,
			data: { error: 'Bad Request' },
			message: 'HTTP 400 Bad Request'
		})
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider()
		rp.setQueue(true)
		rp.setEncryption({
			enabled: true,
			key: secretKey
		})

		const sensitiveData = { creditCard: '4111-2222-3333-4444', cvv: '123' }
		await rp.registerRequest('/api/checkout', {
			method: 'POST',
			body: sensitiveData
		})

		await RequestQueue.flushAll()

		// Queue empty, dead letter populated
		expect(RequestQueue.getQueue()).toHaveLength(0)
		const deadLetter = RequestQueue.getDeadLetterQueue()
		expect(deadLetter).toHaveLength(1)

		const deadItem = deadLetter[0]
		expect((deadItem.options.body as { __encrypted?: boolean }).__encrypted).toBe(true)
		expect(deadItem.lastError).not.toContain('4111-2222-3333-4444')
		expect(deadItem.lastError).not.toContain('123')

		const dlAdapter = QueueStorageFactory.getAdapter(EQueueStorage.Memory)
		const rawDl = JSON.stringify(await dlAdapter.loadDeadLetter())
		expect(rawDl).not.toContain('4111-2222-3333-4444')
		expect(rawDl).not.toContain('"cvv":"123"')
	})

	it('encryption failure does not fall back to plaintext; request rejects and queue stays empty', async () => {
		const rp = new RequestProvider()
		rp.setQueue(true)
		// Configure with an invalid key provider that rejects
		rp.setEncryption({
			enabled: true,
			key: () => Promise.reject(new Error('KMS Key Access Denied'))
		})

		await expect(
			rp.registerRequest('/api/secure-action', {
				method: 'POST',
				body: { confidential: 'top-secret' }
			})
		).rejects.toThrow(/KMS Key Access Denied/)

		// Queue must remain completely empty (no plaintext fallback)
		expect(RequestQueue.getQueue()).toHaveLength(0)
	})

	it('correctly encrypts only listed fields in fields mode when queued', async () => {
		const rp = new RequestProvider()
		rp.setQueue(true)
		rp.setEncryption({
			enabled: true,
			key: secretKey,
			fields: ['ssn']
		})

		await rp.registerRequest('/api/patients', {
			method: 'POST',
			body: {
				id: 'rec-123',
				patientName: 'Bob Builder',
				ssn: '111-22-3333'
			}
		})

		const queue = RequestQueue.getQueue()
		expect(queue).toHaveLength(1)
		const body = queue[0].options.body as { id: string; patientName: string; ssn: { __encrypted?: boolean; ciphertext?: string } }

		// Unlisted fields remain unencrypted
		expect(body.id).toBe('rec-123')
		expect(body.patientName).toBe('Bob Builder')
		// Listed field is an encrypted envelope
		expect(body.ssn.__encrypted).toBe(true)
		expect(typeof body.ssn.ciphertext).toBe('string')
	})
})
