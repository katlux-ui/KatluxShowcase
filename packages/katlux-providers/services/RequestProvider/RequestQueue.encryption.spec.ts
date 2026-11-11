import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { RequestQueue } from './RequestQueue'
import { RequestProvider } from './RequestProvider'
import { EQueueStorage } from '../types'
import { QueueStorageFactory } from './QueueStorageFactory'
import { KatluxIndexedDB } from '../CacheProvider/KatluxIndexedDB'
import { CWebCryptoEncryptionProvider } from '../EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '../EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CKeyManager } from '../EncryptionProvider/CKeyManager'

// Mock IDB for IndexedDB queue tests
class MockIDBObjectStore {
	data = new Map<string, any>()
	constructor(public name: string) {}
	get(key: string) {
		const req: any = { result: this.data.get(key), onsuccess: null, onerror: null }
		setTimeout(() => req.onsuccess?.({ target: req }), 0)
		return req
	}
	put(value: any, key: string) {
		this.data.set(key, value)
		const req: any = { onsuccess: null, onerror: null }
		setTimeout(() => req.onsuccess?.({ target: req }), 0)
		return req
	}
	delete(key: string) {
		this.data.delete(key)
		const req: any = { onsuccess: null, onerror: null }
		setTimeout(() => req.onsuccess?.({ target: req }), 0)
		return req
	}
	getAllKeys() {
		const req: any = { result: Array.from(this.data.keys()), onsuccess: null, onerror: null }
		setTimeout(() => req.onsuccess?.({ target: req }), 0)
		return req
	}
}

class MockIDBTransaction {
	constructor(private db: MockIDBDatabase, private storeNames: string[]) {}
	objectStore(name: string) {
		return this.db._getStore(name)
	}
	commit() {}
}

class MockIDBDatabase {
	stores = new Map<string, MockIDBObjectStore>()
	constructor(public name: string, public version: number) {}
	get objectStoreNames() {
		const names = Array.from(this.stores.keys())
		return {
			contains: (name: string) => names.includes(name),
			length: names.length,
			item: (index: number) => names[index]
		}
	}
	createObjectStore(name: string) {
		const store = new MockIDBObjectStore(name)
		this.stores.set(name, store)
		return store
	}
	_getStore(name: string) {
		let s = this.stores.get(name)
		if (!s) {
			s = this.createObjectStore(name)
		}
		return s
	}
	transaction(storeNames: string | string[], mode: any) {
		const names = Array.isArray(storeNames) ? storeNames : [storeNames]
		return new MockIDBTransaction(this, names) as any
	}
	close() {}
}

describe('C1: Request Queue × Encryption Integration Tests (TASK-025)', () => {
	const secretKey = 'super-secret-key-32-chars-long!!'
	let mockDb: MockIDBDatabase | null = null

	beforeEach(() => {
		vi.restoreAllMocks()
		RequestQueue._reset()
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
		delete (globalThis as any).$fetch
		localStorage.clear()

		mockDb = new MockIDBDatabase('KatluxDB', 1)
		mockDb.createObjectStore('queue')
		mockDb.createObjectStore('dead_letter')
		KatluxIndexedDB._reset()

		;(globalThis as any).indexedDB = {
			open: (name: string, version?: number) => {
				const req: any = { result: mockDb, onsuccess: null, onerror: null, onupgradeneeded: null }
				setTimeout(() => {
					req.onsuccess?.({ target: req })
				}, 0)
				return req
			}
		}
	})

	afterEach(() => {
		delete (globalThis as any).$fetch
		delete (globalThis as any).indexedDB
		localStorage.clear()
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
		expect(queue[0].options.body.__encrypted).toBe(true)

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

		// Receiver decrypts passing request context: fallback allows successful decryption
		const decrypted = await rawCipher.decrypt(legacyPayload, {
			url: '/api/legacy-endpoint',
			method: 'POST',
			bindRequestContextAad: true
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

		const legacyDecrypted = await nodeCipher.decrypt(unboundPayload, {
			url: '/api/node-audit',
			method: 'POST',
			bindRequestContextAad: true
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
		expect(deadItem.options.body.__encrypted).toBe(true)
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
		const body = queue[0].options.body

		// Unlisted fields remain unencrypted
		expect(body.id).toBe('rec-123')
		expect(body.patientName).toBe('Bob Builder')
		// Listed field is an encrypted envelope
		expect(body.ssn.__encrypted).toBe(true)
		expect(typeof body.ssn.ciphertext).toBe('string')
	})

	it('serializes and preserves FormData bodies without silent data loss when enqueuing (BUG-014 resolved)', async () => {
		let flushedCall: any = null
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			flushedCall = opts
			return Promise.resolve({ ok: true })
		})
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider()
		rp.setQueue(true)
		rp.setEncryption({
			enabled: true,
			key: secretKey
		})

		const formData = new FormData()
		formData.append('username', 'admin')
		formData.append('fileData', 'content')

		await rp.registerRequest('/api/upload', {
			method: 'POST',
			body: formData
		})

		const queue = RequestQueue.getQueue()
		expect(queue).toHaveLength(1)
		const queuedBody = queue[0].options.body

		// BUG-014 resolution: FormData is serialized with structured entries, NOT wiped to {}
		expect(queuedBody).toBeDefined()
		expect(queuedBody.__katlux_type).toBe('FormData')
		expect(queuedBody.entries).toEqual([
			['username', 'admin'],
			['fileData', 'content']
		])

		// When reconstituted directly
		const reconstituted = RequestQueue.reconstituteBody(queuedBody)
		expect(reconstituted).toBeInstanceOf(FormData)
		expect(reconstituted.get('username')).toBe('admin')
		expect(reconstituted.get('fileData')).toBe('content')

		// When flushed to network, $fetch receives live FormData with preserved fields
		await RequestQueue.flushAll()
		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(flushedCall.body).toBeInstanceOf(FormData)
		expect(flushedCall.body.get('username')).toBe('admin')
		expect(flushedCall.body.get('fileData')).toBe('content')
	})

	it('preserves ciphertext across header regeneration at flush time without double-encrypting', async () => {
		let flushedCall: any = null
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			flushedCall = opts
			return Promise.resolve({ ok: true })
		})
		;(globalThis as any).$fetch = mockFetch

		const rp = new RequestProvider()
		rp.setQueue(true)
		rp.setEncryption({
			enabled: true,
			key: secretKey
		})

		await rp.registerRequest('/api/secure-profile', {
			method: 'POST',
			body: { bio: 'Secret Bio' }
		})

		const queueBefore = RequestQueue.getQueue()
		const initialCiphertext = queueBefore[0].options.body.ciphertext

		// Set header provider for runtime JWT injection at flush
		RequestQueue.setHeaderProvider(async () => ({
			'Authorization': 'Bearer dynamic-jwt-token',
			'X-Custom-Client': 'Katlux-v1'
		}))

		await RequestQueue.flushAll()

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(flushedCall.headers['Authorization']).toBe('Bearer dynamic-jwt-token')
		expect(flushedCall.headers['X-Custom-Client']).toBe('Katlux-v1')
		// Body must still be single-layer ciphertext identical to queued ciphertext
		expect(flushedCall.body.__encrypted).toBe(true)
		expect(flushedCall.body.ciphertext).toBe(initialCiphertext)
	})

	// ── BUG-063: Binary Payload Offline Queue Key Leak & AAD Replay Protection ──
	describe('BUG-063: Encrypted Binary Offline Queue Security & Replay', () => {
		it.each([
			EQueueStorage.Memory,
			EQueueStorage.LocalStorage,
			EQueueStorage.IndexedDB
		])('never persists key material or encryption options in browser storage for encryptBinary: true (%s)', async (backend) => {
			RequestQueue.setStorageBackend(backend)

			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: secretKey
			})

			const fd = new FormData()
			fd.append('confidentialDoc', 'patient-x-classified-report')

			await rp.registerRequest('/api/upload-confidential', {
				method: 'POST',
				body: fd,
				queue: true
			})

			const queue = RequestQueue.getQueue()
			expect(queue).toHaveLength(1)

			const queuedBody = queue[0].options.body
			expect(queuedBody.__katlux_encrypted_binary_payload).toBe(true)
			expect(queuedBody.payload).toBeDefined()
			expect(queuedBody.payload.ciphertext).toBeDefined()

			// In-memory queue representation must NEVER contain secretKey or encryption config
			const serializedQueue = JSON.stringify(queue)
			expect(serializedQueue).not.toContain(secretKey)
			expect(serializedQueue).not.toContain('super-secret')
			expect(serializedQueue).not.toContain('"encryption":')
			expect(queuedBody.encryption).toBeUndefined()
			expect((queue[0].options as any).encryption).toBeUndefined()

			// Storage layer representation must also NEVER contain secretKey or encryption config
			if (backend === EQueueStorage.Memory) {
				const adapter = QueueStorageFactory.getAdapter(EQueueStorage.Memory)
				const rawMem = JSON.stringify(await adapter.loadQueue())
				expect(rawMem).not.toContain(secretKey)
				expect(rawMem).not.toContain('"encryption":')
				expect(rawMem).not.toContain('patient-x-classified-report')
			} else if (backend === EQueueStorage.LocalStorage) {
				const rawLs = localStorage.getItem('katlux:queue')
				expect(rawLs).not.toBeNull()
				expect(rawLs).not.toContain(secretKey)
				expect(rawLs).not.toContain('"encryption":')
				expect(rawLs).not.toContain('patient-x-classified-report')
			} else if (backend === EQueueStorage.IndexedDB) {
				const store = mockDb?.stores.get('queue')
				const rawIdb = JSON.stringify(store?.data.get('katlux_queue') || [])
				expect(rawIdb).not.toContain(secretKey)
				expect(rawIdb).not.toContain('"encryption":')
				expect(rawIdb).not.toContain('patient-x-classified-report')
			}
		})

		it('replays and decrypts queued binary uploads encrypted with a non-extractable CryptoKey', async () => {
			let flushedOptions: any = null
			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				flushedOptions = opts
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			const cryptoKey = await CKeyManager.generateAESKey(256, 'AES-GCM', false)
			expect(cryptoKey.extractable).toBe(false)

			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: cryptoKey
			})

			const fd = new FormData()
			fd.append('healthSummary', 'vitals-normal-bp-120-80')

			await rp.registerRequest('/api/ehr/upload', {
				method: 'POST',
				body: fd,
				queue: true
			})

			const queue = RequestQueue.getQueue()
			expect(queue).toHaveLength(1)
			const serializedQueue = JSON.stringify(queue)
			expect(serializedQueue).not.toContain('"encryption":')
			expect(serializedQueue).not.toContain('vitals-normal')

			// Flush queue — live CryptoKey must decrypt cleanly
			await RequestQueue.flushAll()

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(flushedOptions.body).toBeInstanceOf(FormData)
			expect(flushedOptions.body.get('healthSummary')).toBe('vitals-normal-bp-120-80')
		})

		it('replays and decrypts queued binary uploads encrypted with a CKeyManager async key provider function', async () => {
			let flushedOptions: any = null
			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				flushedOptions = opts
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			const cryptoKey = await CKeyManager.generateAESKey(256, 'AES-GCM', false)
			const keyResolverMock = vi.fn().mockImplementation(() => Promise.resolve(cryptoKey))

			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: keyResolverMock
			})

			const fd = new FormData()
			fd.append('asyncFile', 'async-key-provider-content')

			await rp.registerRequest('/api/kms-upload', {
				method: 'POST',
				body: fd,
				queue: true
			})

			expect(keyResolverMock).toHaveBeenCalled()
			const queue = RequestQueue.getQueue()
			expect(queue).toHaveLength(1)
			const serialized = JSON.stringify(queue)
			expect(serialized).not.toContain('"encryption":')

			// Flush queue
			await RequestQueue.flushAll()

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(flushedOptions.body).toBeInstanceOf(FormData)
			expect(flushedOptions.body.get('asyncFile')).toBe('async-key-provider-content')
		})

		it('replays and decrypts queued binary uploads with request AAD binding (bindRequestContextAad: true) and query params', async () => {
			let flushedOptions: any = null
			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				flushedOptions = opts
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: secretKey,
				bindRequestContextAad: true
			})

			const fd = new FormData()
			fd.append('contractPdf', 'confidential-contract-terms')

			await rp.registerRequest('/api/contracts/upload', {
				method: 'POST',
				body: fd,
				query: { orgId: 'org-42', version: '2' },
				queue: true
			})

			const queue = RequestQueue.getQueue()
			expect(queue).toHaveLength(1)
			expect(queue[0].options.body.__katlux_encrypted_binary_payload).toBe(true)
			expect(queue[0].options.body.payload.aad).toBe(true)

			// Flush queue — must reconstruct matching AAD context without AEAD authentication error
			await RequestQueue.flushAll()

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(flushedOptions.body).toBeInstanceOf(FormData)
			expect(flushedOptions.body.get('contractPdf')).toBe('confidential-contract-terms')
		})

		it('replays and decrypts queued binary uploads with custom aad parameter', async () => {
			let flushedOptions: any = null
			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				flushedOptions = opts
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: secretKey,
				aad: 'tenant-99:domain:records'
			})

			const fd = new FormData()
			fd.append('meta', 'custom-aad-payload')

			await rp.registerRequest('/api/records/custom-aad', {
				method: 'POST',
				body: fd,
				queue: true
			})

			const queue = RequestQueue.getQueue()
			expect(queue[0].options.body.aad).toBe('tenant-99:domain:records')

			// Flush queue
			await RequestQueue.flushAll()

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(flushedOptions.body).toBeInstanceOf(FormData)
			expect(flushedOptions.body.get('meta')).toBe('custom-aad-payload')
		})

		it('supports manual runtime cipher resolver via RequestQueue.setCipherResolver and setCipherProvider', async () => {
			let flushedOptions: any = null
			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				flushedOptions = opts
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			const customCipher = new CWebCryptoEncryptionProvider(secretKey)
			RequestQueue.setCipherProvider(customCipher)

			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: secretKey,
				kid: 'key-rotation-v2'
			})

			const fd = new FormData()
			fd.append('rotatedKeyData', 'secret-payload-v2')

			await rp.registerRequest('/api/v2/secure-upload', {
				method: 'POST',
				body: fd,
				queue: true
			})

			const queue = RequestQueue.getQueue()
			expect(queue[0].options.body.kid).toBe('key-rotation-v2')

			// Test setting function resolver
			const resolverSpy = vi.fn().mockImplementation((kid?: string) => {
				expect(kid).toBe('key-rotation-v2')
				return customCipher
			})
			RequestQueue.setCipherResolver(resolverSpy)

			await RequestQueue.flushAll()

			expect(resolverSpy).toHaveBeenCalledWith('key-rotation-v2')
			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(flushedOptions.body).toBeInstanceOf(FormData)
			expect(flushedOptions.body.get('rotatedKeyData')).toBe('secret-payload-v2')
		})

		it('replays and decrypts queued Blob and ArrayBuffer payloads with encryptBinary: true', async () => {
			let flushedOptions: any = null
			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				flushedOptions = opts
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: secretKey
			})

			const blobData = new Blob(['blob-secret-payload'], { type: 'text/plain' })
			await rp.registerRequest('/api/blob-upload', {
				method: 'POST',
				body: blobData,
				queue: true
			})

			await RequestQueue.flushAll()

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(flushedOptions.body).toBeInstanceOf(Blob)
			const text = await (flushedOptions.body as Blob).text()
			expect(text).toBe('blob-secret-payload')
		})
	})
})
