import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { RequestQueue } from '#providers/RequestProvider/RequestQueue'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { EQueueStorage, type IDeadLetterItem, type IQueuedOperation } from '#providers/types'
import { QueueStorageFactory } from '#providers/RequestProvider/QueueStorageFactory'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import {
	type MockIDBDatabase,
	setupRequestQueueEncryptionEnv,
	teardownRequestQueueEncryptionEnv
} from '#providers/RequestProvider/RequestQueue.encryption.fixtures'

function simulatePageReload(backend: EQueueStorage): void {
	RequestQueue.queue = []
	RequestQueue.deadLetterQueue = []
	RequestQueue.isFlushing = false
	;(RequestQueue as any).initialized = false
	;(RequestQueue as any).initPromise = null
	RequestQueue.setCipherResolver(null)
	RequestProvider.resetEphemeralKeyDiscriminators()
	RequestQueue.setStorageBackend(backend)
}

describe('RequestQueue', () => {
	const secretKey = 'super-secret-key-32-chars-long!!'
	const wrongKey = 'completely-different-key-32-char!'
	let mockDb: MockIDBDatabase | null = null

	beforeEach(() => {
		mockDb = setupRequestQueueEncryptionEnv()
	})

	afterEach(() => {
		vi.restoreAllMocks()
		teardownRequestQueueEncryptionEnv()
	})

	describe('TASK-143: undecryptable record handling and queue non-blocking recovery', () => {
		it.each([
			EQueueStorage.Memory,
			EQueueStorage.LocalStorage,
			EQueueStorage.IndexedDB
		])('quarantines undecryptable record to dead-letter after reload when no cipher is registered and flushes subsequent unencrypted record (%s)', async (backend) => {
			RequestQueue.setStorageBackend(backend)

			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: secretKey,
				kid: 'reload-kid-v1'
			})

			const fd = new FormData()
			fd.append('doc', 'classified-upload-after-reload')

			await rp.registerRequest('/api/upload-encrypted', {
				method: 'POST',
				body: fd,
				queue: true,
				tags: ['uploads']
			})

			await RequestQueue.enqueue({
				url: '/api/public-audit',
				method: 'POST',
				options: { body: { event: 'page-view', ok: true } },
				tags: ['audit']
			})

			expect(RequestQueue.getQueue()).toHaveLength(2)

			// Simulate page reload before any encryption provider is registered
			simulatePageReload(backend)

			const flushedRequests: Array<{ url: string; opts: any }> = []
			const mockFetch = vi.fn().mockImplementation((url, opts) => {
				flushedRequests.push({ url, opts })
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			const onNetworkError = vi.fn()
			const onDeadLetter = vi.fn()
			RequestQueue.onNetworkError(onNetworkError)
			RequestQueue.onDeadLetter(onDeadLetter)

			// Flush once — undecryptable record moves to dead-letter and subsequent unencrypted record flushes immediately
			await RequestQueue.flushAll()

			expect(onNetworkError).not.toHaveBeenCalled()
			expect(onDeadLetter).toHaveBeenCalledTimes(1)
			expect(RequestQueue.getQueue()).toHaveLength(0)

			const deadLetter = RequestQueue.getDeadLetterQueue()
			expect(deadLetter).toHaveLength(1)
			expect(deadLetter[0].url).toBe('/api/upload-encrypted')
			expect(deadLetter[0].httpStatus).toBeUndefined()
			expect(deadLetter[0].flushAttempts).toBe(1)
			expect(deadLetter[0].lastError).toContain('no cipher provider registered')
			expect(deadLetter[0].lastError).not.toContain('classified-upload-after-reload')

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(flushedRequests[0].url).toBe('/api/public-audit')
			expect(flushedRequests[0].opts.body).toEqual({ event: 'page-view', ok: true })

			// Subsequent flushes remain clean and do not block
			for (let i = 0; i < 4; i++) {
				await RequestQueue.flushAll()
			}
			expect(onNetworkError).not.toHaveBeenCalled()
			expect(mockFetch).toHaveBeenCalledTimes(1)

			// Positive recovery pair: registering the cipher later and retrying the dead-lettered item succeeds
			const recoveredCipher = new CWebCryptoEncryptionProvider(secretKey)
			RequestQueue.setCipherProvider(recoveredCipher)
			await RequestQueue.retryOne(deadLetter[0].id)
			await RequestQueue.flushAll()

			expect(mockFetch).toHaveBeenCalledTimes(2)
			expect(flushedRequests[1].url).toBe('/api/upload-encrypted')
			expect(flushedRequests[1].opts.body).toBeInstanceOf(FormData)
			expect(flushedRequests[1].opts.body.get('doc')).toBe('classified-upload-after-reload')
			expect(RequestQueue.getDeadLetterQueue()).toHaveLength(0)
		})

		it('moves AEAD decryption failures (wrong key or missing legacy baseAad) to dead-letter and flushes subsequent unencrypted records', async () => {
			const flushedUrls: string[] = []
			const mockFetch = vi.fn().mockImplementation((url) => {
				flushedUrls.push(url)
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			const onNetworkError = vi.fn()
			const onDeadLetter = vi.fn()
			RequestQueue.onNetworkError(onNetworkError)
			RequestQueue.onDeadLetter(onDeadLetter)

			// 1) Record encrypted with secretKey, will be flushed with wrongKey
			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: secretKey
			})
			const fd1 = new FormData()
			fd1.append('secret', 'cannot-decrypt-with-wrong-key')
			await rp.registerRequest('/api/wrong-key', { method: 'POST', body: fd1, queue: true })

			// 2) Record simulating a pre-fix baseAad wrapper (payload.aad === true without persisted aad)
			const cipher = new CWebCryptoEncryptionProvider(secretKey)
			const serializedFd = await RequestQueue.serializeBody(fd1)
			const baseAadPayload = await cipher.encrypt(serializedFd, { baseAad: 'tenant:old-base-aad' })
			await RequestQueue.enqueue({
				url: '/api/missing-base-aad',
				method: 'POST',
				options: {
					body: {
						__katlux_encrypted_binary_payload: true,
						payload: baseAadPayload
					}
				},
				tags: []
			})

			// 3) Unrelated unencrypted record behind both undecryptable records
			await RequestQueue.enqueue({
				url: '/api/unencrypted-behind',
				method: 'POST',
				options: { body: { message: 'hello-world' } },
				tags: ['plain']
			})

			// Swap to wrong cipher provider
			RequestQueue.setCipherProvider(new CWebCryptoEncryptionProvider(wrongKey))

			await RequestQueue.flushAll()

			expect(onNetworkError).not.toHaveBeenCalled()
			expect(onDeadLetter).toHaveBeenCalledTimes(2)
			expect(RequestQueue.getQueue()).toHaveLength(0)
			expect(RequestQueue.getDeadLetterQueue().map(i => i.url)).toEqual([
				'/api/wrong-key',
				'/api/missing-base-aad'
			])
			expect(flushedUrls).toEqual(['/api/unencrypted-behind'])
		})

		it('moves tampered encrypted binary wrappers and corrupt serialized bodies to dead-letter and flushes subsequent records', async () => {
			const flushedUrls: string[] = []
			const mockFetch = vi.fn().mockImplementation((url) => {
				flushedUrls.push(url)
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			const onNetworkError = vi.fn()
			RequestQueue.onNetworkError(onNetworkError)
			RequestQueue.setCipherProvider(new CWebCryptoEncryptionProvider(secretKey))

			// 1) Tampered wrapper with plaintext payload
			await RequestQueue.enqueue({
				url: '/api/tampered-wrapper',
				method: 'POST',
				options: {
					body: {
						__katlux_encrypted_binary_payload: true,
						payload: { __katlux_type: 'FormData', entries: [['k', 'v']] }
					}
				},
				tags: []
			})

			// 2) Corrupt serialized Blob (non-string base64 data)
			await RequestQueue.enqueue({
				url: '/api/corrupt-blob',
				method: 'POST',
				options: {
					body: {
						__katlux_type: 'Blob',
						type: 'text/plain',
						data: 12345
					}
				},
				tags: []
			})

			// 3) Healthy unencrypted record behind both
			await RequestQueue.enqueue({
				url: '/api/healthy-next',
				method: 'POST',
				options: { body: { ok: true } },
				tags: []
			})

			await RequestQueue.flushAll()

			expect(onNetworkError).not.toHaveBeenCalled()
			expect(RequestQueue.getQueue()).toHaveLength(0)
			const deadLetter = RequestQueue.getDeadLetterQueue()
			expect(deadLetter).toHaveLength(2)
			expect(deadLetter[0].url).toBe('/api/tampered-wrapper')
			expect(deadLetter[0].lastError).toContain('ERR_BINARY_ENCRYPTION_FAILED')
			expect(deadLetter[1].url).toBe('/api/corrupt-blob')
			expect(deadLetter[1].lastError).toContain('Corrupted serialized binary payload')
			expect(flushedUrls).toEqual(['/api/healthy-next'])
		})

		it('moves an undecryptable item to dead-letter during flushOne instead of treating it as a network error', async () => {
			const onNetworkError = vi.fn()
			const onDeadLetter = vi.fn()
			RequestQueue.onNetworkError(onNetworkError)
			RequestQueue.onDeadLetter(onDeadLetter)

			const id = await RequestQueue.enqueue({
				url: '/api/single-undecryptable',
				method: 'POST',
				options: {
					body: {
						__katlux_encrypted_binary_payload: true,
						kid: 'missing-kid',
						payload: { __encrypted: true, ciphertext: 'abc', iv: 'def', alg: 'AES-GCM' }
					}
				},
				tags: []
			})

			await RequestQueue.flushOne(id)

			expect(onNetworkError).not.toHaveBeenCalled()
			expect(onDeadLetter).toHaveBeenCalledTimes(1)
			expect(RequestQueue.getQueue()).toHaveLength(0)
			expect(RequestQueue.getDeadLetterQueue()).toHaveLength(1)
		})

		it('preserves dead-letter capacity guard on local decryption failures without dropping records or skipping ahead', async () => {
			RequestQueue.setMaxDeadLetterSize(1)
			RequestQueue.deadLetterQueue = [
				{
					id: 'dl-existing',
					url: '/api/old-fail',
					method: 'POST',
					options: {},
					tags: [],
					createdAt: Date.now(),
					flushAttempts: 1,
					status: 'pending',
					failedAt: Date.now(),
					lastError: 'prior error'
				}
			]

			const mockFetch = vi.fn().mockResolvedValue({ ok: true })
			;(globalThis as any).$fetch = mockFetch

			const onError = vi.fn()
			RequestQueue.onError(onError)

			await RequestQueue.enqueue({
				url: '/api/undecryptable-cap',
				method: 'POST',
				options: {
					body: {
						__katlux_encrypted_binary_payload: true,
						kid: 'missing',
						payload: { __encrypted: true, ciphertext: 'abc', iv: 'def', alg: 'AES-GCM' }
					}
				},
				tags: []
			})
			await RequestQueue.enqueue({
				url: '/api/after-cap',
				method: 'POST',
				options: { body: { ok: true } },
				tags: []
			})

			await RequestQueue.flushAll()

			expect(onError).toHaveBeenCalledTimes(1)
			expect(onError.mock.calls[0][0].message).toContain('Dead-letter queue reached capacity')
			expect(RequestQueue.getQueue()).toHaveLength(2)
			expect(RequestQueue.getQueue()[0].status).toBe('pending')
			expect(mockFetch).not.toHaveBeenCalled()
		})
	})

	describe('TASK-143: Date query AAD & baseAad post-reload compatibility', () => {
		it('decrypts request-context-bound encrypted binary uploads with Date query parameters across a page reload', async () => {
			RequestQueue.setStorageBackend(EQueueStorage.LocalStorage)

			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: secretKey,
				bindRequestContextAad: true
			})

			const fd = new FormData()
			fd.append('report', 'date-query-bound-payload')

			const since = new Date('2026-05-01T12:30:00.000Z')
			const rangeEnd = new Date('2026-05-02T00:00:00.000Z')
			await rp.registerRequest('/api/reports/upload', {
				method: 'POST',
				body: fd,
				query: {
					since,
					dates: [since, rangeEnd],
					invalidDate: new Date('invalid')
				},
				queue: true
			})

			// Simulate full page reload from LocalStorage (Date serialized as ISO string)
			simulatePageReload(EQueueStorage.LocalStorage)

			let flushedOpts: any = null
			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				flushedOpts = opts
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			// Re-register encryption provider after reload
			const rpAfterReload = new RequestProvider()
			rpAfterReload.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: secretKey,
				bindRequestContextAad: true
			})

			await RequestQueue.flushAll()

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(RequestQueue.getQueue()).toHaveLength(0)
			expect(RequestQueue.getDeadLetterQueue()).toHaveLength(0)
			expect(flushedOpts.body).toBeInstanceOf(FormData)
			expect(flushedOpts.body.get('report')).toBe('date-query-bound-payload')
		})

		it('decrypts encrypted binary uploads configured with baseAad (with and without bindRequestContextAad) across a page reload', async () => {
			RequestQueue.setStorageBackend(EQueueStorage.LocalStorage)

			const rp1 = new RequestProvider()
			rp1.setQueue(true)
			rp1.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: secretKey,
				baseAad: 'tenant:88:uploads',
				bindRequestContextAad: true
			})

			const fd1 = new FormData()
			fd1.append('doc', 'base-aad-with-context')
			await rp1.registerRequest('/api/base-aad-ctx', { method: 'POST', body: fd1, queue: true })

			const rp2 = new RequestProvider()
			rp2.setQueue(true)
			rp2.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: secretKey,
				baseAad: 'tenant:88:static',
				bindRequestContextAad: false
			})

			const fd2 = new FormData()
			fd2.append('doc', 'base-aad-static')
			await rp2.registerRequest('/api/base-aad-static', { method: 'POST', body: fd2, queue: true })

			simulatePageReload(EQueueStorage.LocalStorage)

			const flushedDocs: string[] = []
			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				flushedDocs.push((opts.body as FormData).get('doc') as string)
				return Promise.resolve({ ok: true })
			})
			;(globalThis as any).$fetch = mockFetch

			RequestQueue.setCipherProvider(new CWebCryptoEncryptionProvider(secretKey))

			await RequestQueue.flushAll()

			expect(mockFetch).toHaveBeenCalledTimes(2)
			expect(flushedDocs).toEqual(['base-aad-with-context', 'base-aad-static'])
			expect(RequestQueue.getQueue()).toHaveLength(0)
			expect(RequestQueue.getDeadLetterQueue()).toHaveLength(0)
		})
	})

	describe('TASK-143: startup cleanup of legacy-format records containing keys', () => {
		it.each([
			EQueueStorage.Memory,
			EQueueStorage.LocalStorage,
			EQueueStorage.IndexedDB
		])('scrubs legacy key material from persisted queue and dead-letter records on init() and re-persists cleaned storage (%s)', async (backend) => {
			RequestQueue.setStorageBackend(backend)
			const adapter = QueueStorageFactory.getAdapter(backend)

			const cipher = new CWebCryptoEncryptionProvider(secretKey)
			const fd = new FormData()
			fd.append('legacyField', 'legacy-secret-upload')
			const serializedFd = await RequestQueue.serializeBody(fd)
			const encryptedEnvelope = await cipher.encrypt(serializedFd, {
				url: '/api/legacy-upload',
				method: 'POST',
				baseAad: 'tenant:legacy-42',
				bindRequestContextAad: true
			})

			const legacyQueueItem: IQueuedOperation = {
				id: 'legacy-q-1',
				url: '/api/legacy-upload',
				method: 'POST',
				tags: ['legacy'],
				createdAt: Date.now() - 5000,
				flushAttempts: 0,
				status: 'pending',
				options: {
					encryption: {
						enabled: true,
						key: 'leaked-options-passphrase-111'
					},
					key: 'leaked-options-raw-key-222',
					body: {
						__katlux_encrypted_binary_payload: true,
						payload: encryptedEnvelope,
						key: 'leaked-body-raw-key-333',
						privateKey: 'leaked-private-key-444',
						recipientPrivateKey: 'leaked-recipient-priv-555',
						hmacKey: 'leaked-hmac-key-666',
						encryption: {
							enabled: true,
							encryptBinary: true,
							key: secretKey,
							kid: 'legacy-kid-1',
							baseAad: 'tenant:legacy-42',
							bindRequestContextAad: true,
							algorithm: 'AES-GCM'
						}
					}
				} as any
			}

			const legacyDeadItem: IDeadLetterItem = {
				id: 'legacy-dl-1',
				url: '/api/legacy-dead',
				method: 'POST',
				tags: ['legacy'],
				createdAt: Date.now() - 10000,
				failedAt: Date.now() - 4000,
				lastError: 'HTTP 400',
				httpStatus: 400,
				flushAttempts: 1,
				status: 'pending',
				options: {
					encryption: { enabled: true, key: 'leaked-dl-options-key-777' },
					body: {
						__katlux_encrypted_binary_payload: true,
						payload: encryptedEnvelope,
						encryption: { enabled: true, key: 'leaked-dl-body-key-888', kid: 'legacy-dl-kid' }
					}
				} as any
			}

			// Seed storage directly with legacy records containing keys
			await adapter.saveQueue([legacyQueueItem])
			await adapter.saveDeadLetter([legacyDeadItem])

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			await RequestQueue.init()
			expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Removed legacy encryption key material'))

			const assertScrubbed = (raw: string) => {
				expect(raw).not.toContain(secretKey)
				expect(raw).not.toContain('leaked-options-passphrase-111')
				expect(raw).not.toContain('leaked-options-raw-key-222')
				expect(raw).not.toContain('leaked-body-raw-key-333')
				expect(raw).not.toContain('leaked-private-key-444')
				expect(raw).not.toContain('leaked-recipient-priv-555')
				expect(raw).not.toContain('leaked-hmac-key-666')
				expect(raw).not.toContain('leaked-dl-options-key-777')
				expect(raw).not.toContain('leaked-dl-body-key-888')
				expect(raw).not.toContain('"encryption":')
			}

			// 1. In-memory state scrubbed, non-secret metadata preserved
			const loadedQueue = RequestQueue.getQueue()
			expect(loadedQueue).toHaveLength(1)
			assertScrubbed(JSON.stringify(loadedQueue))
			const bodyMeta = loadedQueue[0].options.body as Record<string, unknown>
			expect(bodyMeta.kid).toBe('legacy-kid-1')
			expect(bodyMeta.aad).toBe('tenant:legacy-42')
			expect(bodyMeta.bindRequestContextAad).toBe(true)
			expect(bodyMeta.algorithm).toBe('AES-GCM')

			const loadedDl = RequestQueue.getDeadLetterQueue()
			expect(loadedDl).toHaveLength(1)
			assertScrubbed(JSON.stringify(loadedDl))
			expect((loadedDl[0].options.body as Record<string, unknown>).kid).toBe('legacy-dl-kid')

			// 2. Underlying storage scrubbed immediately on startup
			assertScrubbed(JSON.stringify(await adapter.loadQueue()))
			assertScrubbed(JSON.stringify(await adapter.loadDeadLetter()))

			if (backend === EQueueStorage.LocalStorage) {
				assertScrubbed(localStorage.getItem('katlux:queue') || '')
				assertScrubbed(localStorage.getItem('katlux:dead_letter') || '')
			} else if (backend === EQueueStorage.IndexedDB) {
				assertScrubbed(JSON.stringify(mockDb?.stores.get('queue')?.data.get('katlux_queue') || []))
				assertScrubbed(JSON.stringify(mockDb?.stores.get('dead_letter')?.data.get('katlux_dead_letter') || []))
			}

			// 3. Negative security check: without a registered cipher, legacy record cannot self-decrypt and moves to dead-letter
			await RequestQueue.enqueue({
				url: '/api/after-legacy',
				method: 'POST',
				options: { body: { clean: true } },
				tags: []
			})

			const flushed: Array<{ url: string; body: any }> = []
			;(globalThis as any).$fetch = vi.fn().mockImplementation((url, opts) => {
				flushed.push({ url, body: opts.body })
				return Promise.resolve({ ok: true })
			})

			await RequestQueue.flushAll()

			expect(flushed).toHaveLength(1)
			expect(flushed[0].url).toBe('/api/after-legacy')
			expect(RequestQueue.getDeadLetterQueue().map(i => i.id)).toContain('legacy-q-1')

			// 4. Positive recovery: once matching cipher is registered, sanitized legacy record decrypts using migrated metadata
			RequestQueue.setCipherProvider(cipher)
			await RequestQueue.retryOne('legacy-q-1')
			await RequestQueue.flushAll()

			expect(flushed).toHaveLength(2)
			expect(flushed[1].url).toBe('/api/legacy-upload')
			expect(flushed[1].body).toBeInstanceOf(FormData)
			expect(flushed[1].body.get('legacyField')).toBe('legacy-secret-upload')
		})
	})

	describe('TASK-143: complementary network error, HTTP error, and RequestProvider.resolveCipherProvider invariants', () => {
		it('still treats genuine transient network failures as retryable network errors and stops on first failure', async () => {
			const mockFetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
			;(globalThis as any).$fetch = mockFetch

			const onNetworkError = vi.fn()
			const onDeadLetter = vi.fn()
			RequestQueue.onNetworkError(onNetworkError)
			RequestQueue.onDeadLetter(onDeadLetter)

			await RequestQueue.enqueue({
				url: '/api/first-online',
				method: 'POST',
				options: { body: { step: 1 } },
				tags: []
			})
			await RequestQueue.enqueue({
				url: '/api/second-online',
				method: 'POST',
				options: { body: { step: 2 } },
				tags: []
			})

			await RequestQueue.flushAll()

			// Genuine network error: stays in queue, triggers onNetworkError, does NOT move to dead-letter, halts before item 2
			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(onNetworkError).toHaveBeenCalledTimes(1)
			expect(onDeadLetter).not.toHaveBeenCalled()
			expect(RequestQueue.getQueue()).toHaveLength(2)
			expect(RequestQueue.getQueue()[0].flushAttempts).toBe(1)
			expect(RequestQueue.getQueue()[0].status).toBe('pending')
			expect(RequestQueue.getDeadLetterQueue()).toHaveLength(0)

			// When network recovers, both items flush in FIFO order
			mockFetch.mockResolvedValue({ ok: true })
			await RequestQueue.flushAll()

			expect(mockFetch).toHaveBeenCalledTimes(3)
			expect(RequestQueue.getQueue()).toHaveLength(0)
		})

		it('preserves stop-on-first-failure for HTTP 4xx/5xx server errors', async () => {
			const mockFetch = vi.fn().mockRejectedValue({
				status: 400,
				message: 'Bad Request'
			})
			;(globalThis as any).$fetch = mockFetch

			await RequestQueue.enqueue({
				url: '/api/order-create',
				method: 'POST',
				options: { body: { id: 1 } },
				tags: []
			})
			await RequestQueue.enqueue({
				url: '/api/order-update',
				method: 'PUT',
				options: { body: { id: 1, paid: true } },
				tags: []
			})

			await RequestQueue.flushAll()

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(RequestQueue.getDeadLetterQueue()).toHaveLength(1)
			expect(RequestQueue.getDeadLetterQueue()[0].httpStatus).toBe(400)
			expect(RequestQueue.getQueue()).toHaveLength(1)
			expect(RequestQueue.getQueue()[0].url).toBe('/api/order-update')
		})

		it('RequestProvider.resolveCipherProvider returns undefined when no provider is registered after reload and resolves matching kids', () => {
			// Fresh session / post-reload with no providers registered
			expect(RequestProvider.resolveCipherProvider('key-v1')).toBeUndefined()
			expect(RequestProvider.resolveCipherProvider(undefined)).toBeUndefined()

			const rpV2 = new RequestProvider()
			rpV2.setEncryption({
				enabled: true,
				key: secretKey,
				kid: 'key-v2'
			})

			// Forbidden kid must return undefined
			expect(RequestProvider.resolveCipherProvider('__proto__')).toBeUndefined()
			// Matching kid resolves cleanly
			expect(RequestProvider.resolveCipherProvider('key-v2')).toBeDefined()
			// Unspecified kid resolves active provider
			expect(RequestProvider.resolveCipherProvider(undefined)).toBeDefined()
		})
	})
})

