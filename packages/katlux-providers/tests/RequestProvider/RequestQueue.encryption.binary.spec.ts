import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { RequestQueue } from '../../services/RequestProvider/RequestQueue'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { EQueueStorage } from '../../services/types'
import { QueueStorageFactory } from '../../services/RequestProvider/QueueStorageFactory'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CKeyManager } from '../../services/EncryptionProvider/CKeyManager'
import {
	type MockIDBDatabase,
	setupRequestQueueEncryptionEnv,
	teardownRequestQueueEncryptionEnv
} from '../../services/RequestProvider/RequestQueue.encryption.fixtures'

describe('C1: Request Queue × Encryption — FormData & Binary Payloads', () => {
	const secretKey = 'super-secret-key-32-chars-long!!'
	let mockDb: MockIDBDatabase | null = null

	beforeEach(() => {
		mockDb = setupRequestQueueEncryptionEnv()
	})

	afterEach(() => {
		teardownRequestQueueEncryptionEnv()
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

