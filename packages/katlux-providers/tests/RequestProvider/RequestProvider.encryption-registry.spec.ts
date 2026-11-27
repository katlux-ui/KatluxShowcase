import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { RequestProviderRegistry } from '#providers/RequestProvider/RequestProviderRegistry'
import { RequestQueue } from '#providers/RequestProvider/RequestQueue'
import { CAPIFlatClientDataProvider } from '#providers/DataProvider/CAPIFlatClientDataProvider'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { EQueueStorage } from '#providers/types'

describe('RequestProvider', () => {
	const keyA = 'tenant-alpha-secret-key-32-chars!'
	const keyB = 'tenant-bravo-secret-key-32-chars!'
	const origUseRequestEvent = (globalThis as any).useRequestEvent
	const origFetch = (globalThis as any).$fetch

	beforeEach(() => {
		RequestProvider.resetEphemeralKeyDiscriminators()
		RequestProvider.setContextResolver(undefined)
		RequestProviderRegistry.clear()
		RequestQueue._reset()
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
		delete (globalThis as any).useRequestEvent
		delete (globalThis as any).$fetch
	})

	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
		RequestProvider.resetEphemeralKeyDiscriminators()
		RequestProvider.setContextResolver(undefined)
		RequestProviderRegistry.clear()
		RequestQueue._reset()
		if (origUseRequestEvent !== undefined) (globalThis as any).useRequestEvent = origUseRequestEvent
		else delete (globalThis as any).useRequestEvent
		if (origFetch !== undefined) (globalThis as any).$fetch = origFetch
		else delete (globalThis as any).$fetch
	})

	describe('Encrypted provider registry weak references & lifecycle cleanup', () => {
		it('stores WeakRef entries rather than strong RequestProvider references and deduplicates repeated setEncryption calls', () => {
			const rp = new RequestProvider()
			rp.setEncryption({ enabled: true, key: keyA, kid: 'kid-a-1' })
			rp.setEncryption({ enabled: true, key: keyA, kid: 'kid-a-2' })

			const registry: Set<unknown> = (RequestProvider as any)._activeProvidersWithEncryption
			expect(registry.size).toBe(1)

			const [entry] = [...registry]
			expect(entry).toBeInstanceOf(WeakRef)
			expect(entry).not.toBe(rp)
			expect((entry as WeakRef<RequestProvider>).deref()).toBe(rp)

			expect(RequestProvider.resolveCipherProvider('kid-a-2')).toBeDefined()
			expect(RequestProvider.resolveCipherProvider('kid-a-1')).toBeUndefined()

			rp.dispose()
			expect(registry.size).toBe(0)
		})

		it('prunes collected/dead WeakRef entries automatically during cipher resolution', () => {
			const liveProvider = new RequestProvider()
			liveProvider.setEncryption({ enabled: true, key: keyA, kid: 'live-kid' })

			const registry: Set<WeakRef<RequestProvider>> = (RequestProvider as any)._activeProvidersWithEncryption
			const deadRef = { deref: () => undefined } as unknown as WeakRef<RequestProvider>
			registry.add(deadRef)
			expect(registry.size).toBe(2)

			const resolved = RequestProvider.resolveCipherProvider('live-kid')
			expect(resolved).toBeDefined()
			expect(registry.size).toBe(1)
			expect(registry.has(deadRef)).toBe(false)

			liveProvider.dispose()
			expect(registry.size).toBe(0)
		})

		it('releases encryption config, cached ciphers, registry entries, and captured context on dispose()', () => {
			const rp = new RequestProvider()
			const mockDispose = vi.fn()
			rp.setEncryption({
				enabled: true,
				kid: 'disposable-kid',
				customProvider: {
					encrypt: vi.fn(async (d) => d),
					decrypt: vi.fn(async (d) => d),
					dispose: mockDispose
				}
			})
			RequestProviderRegistry.register(rp, ['items'])
			rp.onDataReceived(() => {})
			;(rp as any)._ambientContext = { token: 'captured' }
			;(rp as any).lastUrl = '/api/items'
			;(rp as any).lastOptions = { headers: { authorization: 'Bearer secret' } }

			// Materialize cached cipher provider
			const cipher = RequestProvider.resolveCipherProvider('disposable-kid')
			expect(cipher).toBeDefined()
			expect(RequestProviderRegistry.getEntries()).toHaveLength(1)

			rp.dispose()

			expect(mockDispose).toHaveBeenCalledTimes(1)
			expect(rp.encryption).toBeUndefined()
			expect((rp as any)._cachedCipherProvider).toBeUndefined()
			expect((rp as any)._ambientContext).toBeUndefined()
			expect(rp.hasLastUrl()).toBe(false)
			expect((rp as any).lastOptions).toBeUndefined()
			expect((rp as any).dataReceivedCallback).toBeUndefined()
			expect(RequestProviderRegistry.getEntries()).toHaveLength(0)
			expect((RequestProvider as any)._activeProvidersWithEncryption.size).toBe(0)
			expect(RequestProvider.resolveCipherProvider('disposable-kid')).toBeUndefined()
		})

		it('unregisters cleanly on clearEncryption() and when setEncryption() disables encryption', () => {
			const rp = new RequestProvider()
			rp.setEncryption({ enabled: true, key: keyA, kid: 'toggle-kid' })
			expect((RequestProvider as any)._activeProvidersWithEncryption.size).toBe(1)

			rp.setEncryption({ enabled: false, key: keyA, kid: 'toggle-kid' })
			expect((RequestProvider as any)._activeProvidersWithEncryption.size).toBe(0)
			expect(RequestProvider.resolveCipherProvider('toggle-kid')).toBeUndefined()

			rp.setEncryption({ enabled: true, key: keyA, kid: 'toggle-kid' })
			expect((RequestProvider as any)._activeProvidersWithEncryption.size).toBe(1)

			rp.clearEncryption()
			expect((RequestProvider as any)._activeProvidersWithEncryption.size).toBe(0)
			expect(RequestProvider.resolveCipherProvider('toggle-kid')).toBeUndefined()
		})
	})

	describe('Strict cipher resolution without cross-provider fallback', () => {
		it('never falls back to another active provider when requested kid does not match', () => {
			const providerA = new RequestProvider()
			providerA.setEncryption({ enabled: true, key: keyA, kid: 'user-a-key' })

			const providerB = new RequestProvider()
			providerB.setEncryption({ enabled: true, key: keyB, kid: 'user-b-key' })

			// Positive: exact kid matches resolve their own provider
			const cipherA = RequestProvider.resolveCipherProvider('user-a-key')
			const cipherB = RequestProvider.resolveCipherProvider('user-b-key')
			expect(cipherA).toBeDefined()
			expect(cipherB).toBeDefined()
			expect(cipherA).not.toBe(cipherB)

			// Negative: unknown kid must return undefined, never fall back to providerB (newest)
			expect(RequestProvider.resolveCipherProvider('user-c-key')).toBeUndefined()
			expect(RequestProvider.resolveCipherProvider('__proto__')).toBeUndefined()

			// Even with a single provider, a non-matching explicit kid must return undefined
			providerB.dispose()
			expect(RequestProvider.resolveCipherProvider('user-b-key')).toBeUndefined()
			expect(RequestProvider.resolveCipherProvider('unknown-kid')).toBeUndefined()
			expect(RequestProvider.resolveCipherProvider('user-a-key')).toBe(cipherA)

			providerA.dispose()
		})

		it('returns undefined for unspecified kid when multiple encrypted providers are active (ambiguous), and resolves only when unambiguous', () => {
			const providerA = new RequestProvider()
			providerA.setEncryption({ enabled: true, key: keyA, kid: 'kid-a' })

			// Positive: single active client provider is unambiguous when kid is omitted
			const soleCipher = RequestProvider.resolveCipherProvider(undefined)
			expect(soleCipher).toBeDefined()

			// Negative: adding a second encrypted provider makes kid-less resolution ambiguous -> must return undefined
			const providerB = new RequestProvider()
			providerB.setEncryption({ enabled: true, key: keyB, kid: 'kid-b' })
			expect(RequestProvider.resolveCipherProvider(undefined)).toBeUndefined()
			expect(RequestProvider.resolveCipherProvider('')).toBeUndefined()

			// Disposing one restores unambiguous single-provider resolution
			providerA.dispose()
			const remainingCipher = RequestProvider.resolveCipherProvider(undefined)
			expect(remainingCipher).toBeDefined()
			expect(remainingCipher).toBe(RequestProvider.resolveCipherProvider('kid-b'))

			providerB.dispose()
			expect(RequestProvider.resolveCipherProvider(undefined)).toBeUndefined()
		})

		it('quarantines queued encrypted binary payload instead of falling back to another user provider when its kid is missing', async () => {
			const mockFetch = vi.fn().mockResolvedValue({ ok: true })
			;(globalThis as any).$fetch = mockFetch

			const userAKey = await CKeyManager.generateAESKey(256, 'AES-GCM', false)
			const userBKey = await CKeyManager.generateAESKey(256, 'AES-GCM', false)
			const userAProvider = new RequestProvider()
			userAProvider.setQueue(true)
			userAProvider.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: userAKey,
				kid: 'user-a-upload-key'
			})

			const fd = new FormData()
			fd.append('file', 'user-a-private-document')
			await userAProvider.registerRequest('/api/upload', {
				method: 'POST',
				body: fd,
				queue: true
			})

			// User A logs out / disposes provider; User B registers a different encrypted provider
			userAProvider.dispose()
			const userBProvider = new RequestProvider()
			userBProvider.setEncryption({
				enabled: true,
				encryptBinary: true,
				key: userBKey,
				kid: 'user-b-upload-key'
			})

			await RequestQueue.flushAll()

			expect(mockFetch).not.toHaveBeenCalled()
			expect(RequestQueue.getQueue()).toHaveLength(0)
			expect(RequestQueue.getDeadLetterQueue()).toHaveLength(1)
			expect(RequestQueue.getDeadLetterQueue()[0].lastError).toContain('no cipher provider registered')

			userBProvider.dispose()
		})
	})

	describe('SSR memory and cross-user isolation', () => {
		it('never registers encrypted RequestProvider or API DataProvider instances in static registry when window is undefined (Node SSR)', () => {
			const origWindowDesc = Object.getOwnPropertyDescriptor(globalThis, 'window')
			Object.defineProperty(globalThis, 'window', {
				value: undefined,
				configurable: true,
				writable: true
			})
			try {
				;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ rows: [], totalCount: 0 })

				const registry: Set<WeakRef<RequestProvider>> = (RequestProvider as any)._activeProvidersWithEncryption

				for (let i = 0; i < 50; i++) {
					const rawKey = new Uint8Array(32).fill(i + 1)
					const rp = new RequestProvider()
					rp.setEncryption({
						enabled: true,
						key: rawKey,
						kid: `ssr-kid-${i}`
					})

					const clientApiProvider = new CAPIFlatClientDataProvider({
						initialLoad: false,
						encryption: {
							enabled: true,
							key: rawKey,
							kid: `ssr-client-kid-${i}`
						}
					})
					const serverApiProvider = new CAPIFlatServerDataProvider({
						initialLoad: false,
						encryption: {
							enabled: true,
							key: rawKey,
							kid: `ssr-server-kid-${i}`
						}
					})
					expect(clientApiProvider.encryption?.enabled).toBe(true)
					expect(serverApiProvider.encryption?.enabled).toBe(true)
				}

				// 50 SSR setups must leave 0 entries in the static encrypted provider registry
				expect(registry.size).toBe(0)
				expect(RequestProvider.resolveCipherProvider('ssr-kid-0')).toBeUndefined()
				expect(RequestProvider.resolveCipherProvider('ssr-kid-49')).toBeUndefined()
				expect(RequestProvider.resolveCipherProvider(undefined)).toBeUndefined()
			} finally {
				if (origWindowDesc) {
					Object.defineProperty(globalThis, 'window', origWindowDesc)
				}
			}
		})

		it('never leaks keys or retains providers across SSR requests resolved via ambient H3 event context', async () => {
			const registry: Set<WeakRef<RequestProvider>> = (RequestProvider as any)._activeProvidersWithEncryption

			let currentEvent: any = null
			RequestProvider.setContextResolver(() => (currentEvent ? { event: currentEvent } : null))

			// Simulate 50 sequential SSR user requests with distinct cookies and encryption keys
			for (let i = 0; i < 50; i++) {
				currentEvent = {
					node: { req: { headers: { cookie: `session=user-${i}`, host: 'app.example.com' } } },
					context: {}
				}
				const rp = new RequestProvider()
				rp.setEncryption({
					enabled: true,
					key: `ssr-event-user-key-${i}-padded!!`,
					kid: `event-user-${i}`
				})
			}

			// Zero static retention across all 50 SSR setups
			expect(registry.size).toBe(0)

			// User B enters SSR and tries to resolve User 0's or any user's cipher
			currentEvent = {
				node: { req: { headers: { cookie: 'session=user-b', host: 'app.example.com' } } },
				context: {}
			}
			expect(RequestProvider.resolveCipherProvider('event-user-0')).toBeUndefined()
			expect(RequestProvider.resolveCipherProvider('event-user-49')).toBeUndefined()
			expect(RequestProvider.resolveCipherProvider(undefined)).toBeUndefined()
		})

		it('blocks resolveCipherProvider during SSR even if a client-side encrypted provider was previously registered, while still allowing instance-level SSR encryption', async () => {
			// Register a client-side provider first
			const clientProvider = new RequestProvider()
			clientProvider.setEncryption({ enabled: true, key: keyA, kid: 'client-kid' })
			expect(RequestProvider.resolveCipherProvider('client-kid')).toBeDefined()

			// Now simulate entering an SSR request via ambient context resolver
			const ssrEvent = {
				node: { req: { headers: { cookie: 'session=ssr-user', host: 'app.example.com' } } },
				context: {}
			}
			RequestProvider.setContextResolver(() => ({ event: ssrEvent }))

			// Negative: SSR must not resolve the static client provider
			expect(RequestProvider.resolveCipherProvider('client-kid')).toBeUndefined()
			expect(RequestProvider.resolveCipherProvider(undefined)).toBeUndefined()

			// Positive: an SSR RequestProvider still encrypts/decrypts its own requests normally
			let capturedBody: any = null
			const mockFetch = vi.fn().mockImplementation((_url, opts) => {
				capturedBody = opts.body
				return Promise.resolve(capturedBody)
			})
			;(globalThis as any).$fetch = mockFetch

			const ssrProvider = new RequestProvider()
			const ssrCryptoKey = await CKeyManager.generateAESKey(256, 'AES-GCM', false)
			ssrProvider.setEncryption({
				enabled: true,
				key: ssrCryptoKey,
				kid: 'ssr-own-kid',
				decryptOnSSR: true
			})

			// SSR provider itself must not be added to the static registry
			expect((RequestProvider as any)._activeProvidersWithEncryption.size).toBe(1)

			const response = await ssrProvider.request('/api/ssr-secure', {
				method: 'POST',
				body: { secret: 'ssr-isolated-value' },
				context: { event: ssrEvent }
			})
			expect(capturedBody.__encrypted).toBe(true)
			expect(response).toEqual({ secret: 'ssr-isolated-value' })

			// Clean up
			RequestProvider.setContextResolver(undefined)
			clientProvider.dispose()
			ssrProvider.dispose()
		})
	})
})
