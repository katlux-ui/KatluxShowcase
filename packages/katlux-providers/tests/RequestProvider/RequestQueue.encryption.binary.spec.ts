import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { RequestQueue } from '#providers/RequestProvider/RequestQueue'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { EQueueStorage } from '#providers/types'
import { QueueStorageFactory } from '#providers/RequestProvider/QueueStorageFactory'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import {
	type MockIDBDatabase,
	setupRequestQueueEncryptionEnv,
	teardownRequestQueueEncryptionEnv
} from '#providers/RequestProvider/RequestQueue.encryption.fixtures'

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
		const queuedBody = queue[0].options.body as { __katlux_type?: string; entries?: Array<[string, string]> }

		// BUG-014 resolution: FormData is serialized with structured entries, NOT wiped to {}
		expect(queuedBody).toBeDefined()
		expect(queuedBody.__katlux_type).toBe('FormData')
		expect(queuedBody.entries).toEqual([
			['username', 'admin'],
			['fileData', 'content']
		])

		// When reconstituted directly
		const reconstituted = RequestQueue.reconstituteBody(queuedBody) as unknown as FormData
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
		const initialCiphertext = (queueBefore[0].options.body as { ciphertext?: string }).ciphertext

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

			const queuedBody = queue[0].options.body as {
				__katlux_encrypted_binary_payload?: boolean
				payload?: { ciphertext?: string }
				encryption?: unknown
			}
			expect(queuedBody.__katlux_encrypted_binary_payload).toBe(true)
			expect(queuedBody.payload).toBeDefined()
			expect(queuedBody.payload!.ciphertext).toBeDefined()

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
			const body = queue[0].options.body as { __katlux_encrypted_binary_payload?: boolean; payload?: { aad?: boolean } }
			expect(body.__katlux_encrypted_binary_payload).toBe(true)
			expect(body.payload?.aad).toBe(true)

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
			expect((queue[0].options.body as { aad?: string }).aad).toBe('tenant-99:domain:records')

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
			expect((queue[0].options.body as { kid?: string }).kid).toBe('key-rotation-v2')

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

	// ── TASK-142: encryptBinary with Field-Level Encryption & Fail-Closed Envelope Verification ──
	describe('TASK-142: encryptBinary ignores field-level filter and fails closed on non-envelope output', () => {
		it.each([
			EQueueStorage.Memory,
			EQueueStorage.LocalStorage,
			EQueueStorage.IndexedDB
		])('encrypts queued FormData (including File bytes and fields) when field-level encryption is configured (%s)', async (backend) => {
			RequestQueue.setStorageBackend(backend)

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
				fields: ['ssn', 'email']
			})

			const fileText = 'classified-medical-attachment-body-987654'
			const fileBase64 = Buffer.from(fileText, 'utf8').toString('base64')
			const file = new File([fileText], 'report.txt', { type: 'text/plain' })
			const fd = new FormData()
			fd.append('attachment', file)
			fd.append('note', 'confidential-form-note-value')

			await rp.registerRequest('/api/upload-field-enc', {
				method: 'POST',
				body: fd,
				queue: true
			})

			const queue = RequestQueue.getQueue()
			expect(queue).toHaveLength(1)
			const queuedBody = queue[0].options.body as {
				__katlux_encrypted_binary_payload?: boolean
				payload?: { __encrypted?: boolean; ciphertext?: string; iv?: string; __katlux_type?: unknown }
			}
			expect(queuedBody.__katlux_encrypted_binary_payload).toBe(true)
			expect(queuedBody.payload?.__encrypted).toBe(true)
			expect(typeof queuedBody.payload?.ciphertext).toBe('string')
			expect(queuedBody.payload!.ciphertext!.length).toBeGreaterThan(0)
			expect(typeof queuedBody.payload?.iv).toBe('string')
			expect(queuedBody.payload?.__katlux_type).toBeUndefined()

			const assertNoPlaintextLeak = (serialized: string) => {
				expect(serialized).not.toContain(fileText)
				expect(serialized).not.toContain(fileBase64)
				expect(serialized).not.toContain('confidential-form-note-value')
				expect(serialized).not.toContain('report.txt')
				expect(serialized).not.toContain('"__katlux_type"')
			}

			assertNoPlaintextLeak(JSON.stringify(queue))

			if (backend === EQueueStorage.Memory) {
				const adapter = QueueStorageFactory.getAdapter(EQueueStorage.Memory)
				assertNoPlaintextLeak(JSON.stringify(await adapter.loadQueue()))
			} else if (backend === EQueueStorage.LocalStorage) {
				const rawLs = localStorage.getItem('katlux:queue')
				expect(rawLs).not.toBeNull()
				assertNoPlaintextLeak(rawLs!)
			} else if (backend === EQueueStorage.IndexedDB) {
				const store = mockDb?.stores.get('queue')
				assertNoPlaintextLeak(JSON.stringify(store?.data.get('katlux_queue') || []))
			}

			// Replay must decrypt and reconstitute the original FormData & File
			await RequestQueue.flushAll()
			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(flushedOptions.body).toBeInstanceOf(FormData)
			expect(flushedOptions.body.get('note')).toBe('confidential-form-note-value')
			const flushedFile = flushedOptions.body.get('attachment')
			expect(flushedFile).toBeInstanceOf(File)
			expect((flushedFile as File).name).toBe('report.txt')
			expect(await (flushedFile as File).text()).toBe(fileText)
		})

		it('encrypts binary payload as a single envelope even when fields overlap internal keys (data/name), valueEncryption is true, and baseAad/aadFields are configured', async () => {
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
				fields: ['data', 'name'],
				valueEncryption: true,
				baseAad: 'tenant:42:uploads',
				aadFields: ['tenantId']
			})

			const blobSecret = 'overlapping-field-secret-payload'
			const blobBase64 = Buffer.from(blobSecret, 'utf8').toString('base64')
			const file = new File([blobSecret], 'secret.bin', { type: 'application/octet-stream' })

			await rp.registerRequest('/api/upload-overlap', {
				method: 'POST',
				body: file,
				queue: true
			})

			const queue = RequestQueue.getQueue()
			expect(queue).toHaveLength(1)
			const queuedBody = queue[0].options.body as {
				__katlux_encrypted_binary_payload?: boolean
				payload?: { __encrypted?: boolean; __katlux_type?: unknown }
				aad?: string
			}
			expect(queuedBody.__katlux_encrypted_binary_payload).toBe(true)
			expect(queuedBody.payload?.__encrypted).toBe(true)
			expect(queuedBody.payload?.__katlux_type).toBeUndefined()
			expect(queuedBody.aad).toBe('tenant:42:uploads')

			const serialized = JSON.stringify(queue)
			expect(serialized).not.toContain(blobSecret)
			expect(serialized).not.toContain(blobBase64)
			expect(serialized).not.toContain('secret.bin')

			await RequestQueue.flushAll()
			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(flushedOptions.body).toBeInstanceOf(File)
			expect((flushedOptions.body as File).name).toBe('secret.bin')
			expect(await (flushedOptions.body as File).text()).toBe(blobSecret)
		})

		it('preserves field-level encryption for non-binary JSON bodies when encryptBinary and fields are both configured', async () => {
			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: secretKey,
				fields: ['ssn']
			})

			await rp.registerRequest('/api/users', {
				method: 'POST',
				body: { id: 'user-7', ssn: '123-45-6789' },
				queue: true
			})

			const queue = RequestQueue.getQueue()
			expect(queue).toHaveLength(1)
			const queuedBody = queue[0].options.body as {
				__katlux_encrypted_binary_payload?: boolean
				id?: string
				ssn?: { __encrypted?: boolean; ciphertext?: string }
			}
			expect(queuedBody.__katlux_encrypted_binary_payload).toBeUndefined()
			expect(queuedBody.id).toBe('user-7')
			expect(queuedBody.ssn?.__encrypted).toBe(true)
			expect(typeof queuedBody.ssn?.ciphertext).toBe('string')
			expect(JSON.stringify(queue)).not.toContain('123-45-6789')
		})

		it.each([
			['plaintext passthrough', (data: any) => data],
			['partial field-encrypted object', () => ({ __katlux_type: 'FormData', entries: { __encrypted: true, ciphertext: 'abc', iv: 'def', alg: 'AES-GCM' } })],
			['empty ciphertext envelope', () => ({ __encrypted: true, ciphertext: '', iv: 'def', alg: 'AES-GCM' })],
			['empty iv envelope', () => ({ __encrypted: true, ciphertext: 'abc', iv: '', alg: 'AES-GCM' })],
			['primitive string output', () => 'not-an-envelope'],
			['null output', () => null]
		])('fails closed without queuing when cipher provider returns %s for encryptBinary', async (_label, fakeEncrypt) => {
			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				customProvider: {
					encrypt: vi.fn().mockImplementation(async (data: any) => fakeEncrypt(data)),
					decrypt: vi.fn().mockImplementation(async (data: any) => data)
				}
			})

			const fd = new FormData()
			fd.append('secret', 'must-never-be-queued-in-plaintext')

			await expect(
				rp.registerRequest('/api/upload-fail-closed', {
					method: 'POST',
					body: fd,
					queue: true
				})
			).rejects.toThrow('ERR_BINARY_ENCRYPTION_FAILED')

			expect(RequestQueue.getQueue()).toHaveLength(0)
			expect(localStorage.getItem('katlux:queue')).toBeNull()
		})

		it('refuses to flush a tampered __katlux_encrypted_binary_payload wrapper whose inner payload is not an encrypted envelope', async () => {
			const mockFetch = vi.fn().mockResolvedValue({ ok: true })
			;(globalThis as any).$fetch = mockFetch

			const cipher = new CWebCryptoEncryptionProvider(secretKey)
			RequestQueue.setCipherProvider(cipher)

			await RequestQueue.enqueue({
				url: '/api/tampered-upload',
				method: 'POST',
				options: {
					body: {
						__katlux_encrypted_binary_payload: true,
						payload: {
							__katlux_type: 'FormData',
							entries: [['secret', 'injected-plaintext']]
						}
					}
				},
				tags: []
			})

			await RequestQueue.flushAll()
			expect(mockFetch).not.toHaveBeenCalled()
		})
	})
})

