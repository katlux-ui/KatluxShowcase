import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CApplicationCache } from '../../services/CacheProvider/CApplicationCache'
import { CMemoryCache } from '../../services/CacheProvider/CMemoryCache'
import { ECacheStrategy } from '../../services/types'
import { fetchWithSSR } from '../../services/hydration/index'

describe('C6: SSR × Payload Encryption & Multi-Tenant Isolation (TASK-025-6)', () => {
	const secretKeyA = 'secret-key-user-a-32-bytes-katlux!'
	const secretKeyB = 'secret-key-user-b-32-bytes-katlux!'

	beforeEach(() => {
		vi.restoreAllMocks()
		;(RequestProvider as any).requestsInFlight = new Map()
		;(RequestProvider as any).requestQueue = []
		;(RequestProvider as any).executing = false
		;(CApplicationCache as any).storage?.clear()
		;(CMemoryCache as any).storage?.clear()
		delete (globalThis as any).$fetch
		delete (globalThis as any).useRequestEvent
		delete (globalThis as any).useNuxtApp
	})

	afterEach(() => {
		vi.restoreAllMocks()
		;(CApplicationCache as any).storage?.clear()
		;(CMemoryCache as any).storage?.clear()
		delete (globalThis as any).$fetch
		delete (globalThis as any).useRequestEvent
		delete (globalThis as any).useNuxtApp
	})

	describe('Concurrent SSR + Encryption Isolation', () => {
		it('isolates concurrent SSR events: distinct users receive data decrypted exclusively with their own keys without in-flight leakage', async () => {
			const cipherA = new CWebCryptoEncryptionProvider(secretKeyA)
			const cipherB = new CWebCryptoEncryptionProvider(secretKeyB)

			const dataA = { userId: 'usr-alice', name: 'Alice Smith', ssn: '111-11-1111', role: 'admin' }
			const dataB = { userId: 'usr-bob', name: 'Bob Jones', ssn: '222-22-2222', role: 'member' }

			const encryptedA = await cipherA.encrypt(dataA)
			const encryptedB = await cipherB.encrypt(dataB)

			const eventA = {
				context: {},
				node: {
					req: {
						headers: {
							host: 'example.com',
							cookie: 'session_token=user_a_session_cookie'
						}
					}
				}
			}

			const eventB = {
				context: {},
				node: {
					req: {
						headers: {
							host: 'example.com',
							cookie: 'session_token=user_b_session_cookie'
						}
					}
				}
			}

			let fetchCallCount = 0
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				fetchCallCount++
				// Simulate realistic asynchronous network latency
				await new Promise(resolve => setTimeout(resolve, 25))

				const cookie = opts?.headers?.cookie || ''
				if (cookie.includes('user_a_session_cookie')) {
					return encryptedA
				}
				if (cookie.includes('user_b_session_cookie')) {
					return encryptedB
				}
				throw new Error(`Unauthenticated SSR request: unexpected cookie '${cookie}'`)
			})
			;(globalThis as any).$fetch = mockFetch

			const provider = new RequestProvider(undefined, undefined, true)

			// Execute two concurrent SSR requests to the exact same URL using registerRequest (which manages in-flight deduplication)
			const [resA, resB] = await Promise.all([
				provider.registerRequest<typeof dataA>('/api/profile/me', {
					context: { event: eventA },
					deduplicate: true,
					encryption: {
						enabled: true,
						key: secretKeyA,
						decryptOnSSR: true
					}
				}),
				provider.registerRequest<typeof dataB>('/api/profile/me', {
					context: { event: eventB },
					deduplicate: true,
					encryption: {
						enabled: true,
						key: secretKeyB,
						decryptOnSSR: true
					}
				})
			])

			// 1. Both requests must hit the backend independently (no cross-user in-flight request hijacking)
			expect(fetchCallCount).toBe(2)
			expect(mockFetch).toHaveBeenCalledTimes(2)

			// 2. User A receives only User A's decrypted data
			expect(resA).toEqual(dataA)
			expect(resA.userId).toBe('usr-alice')
			expect(resA.ssn).toBe('111-11-1111')

			// 3. User B receives only User B's decrypted data
			expect(resB).toEqual(dataB)
			expect(resB.userId).toBe('usr-bob')
			expect(resB.ssn).toBe('222-22-2222')

			// 4. In-flight maps remained strictly isolated per event
			expect((eventA.context as any).__katluxRequestsInFlight).not.toBe(
				(eventB.context as any).__katluxRequestsInFlight
			)
		})
	})

	describe('Hydration Payload Confidentiality', () => {
		it('preserves ciphertext in SSR hydration payload when decryptOnSSR is false (zero plaintext in HTML)', async () => {
			const cipher = new CWebCryptoEncryptionProvider(secretKeyA)
			const secretProfile = {
				id: 'rec-patient-999',
				medicalDiagnosis: 'CONFIDENTIAL-HEALTH-CONDITION-ACUTE',
				prescriptionCode: 'RX-98765'
			}

			const serverEnvelope = await cipher.encrypt(secretProfile, {
				fields: ['medicalDiagnosis', 'prescriptionCode']
			})

			const mockFetch = vi.fn().mockResolvedValue(serverEnvelope)
			;(globalThis as any).$fetch = mockFetch

			const provider = new RequestProvider()
			const serverContext: any = {
				event: {
					node: {
						req: { headers: { host: 'localhost:3000' } }
					}
				},
				payload: { data: {} }
			}

			// Execute SSR fetch using hydration bridge
			const result = await fetchWithSSR<any>(
				'patient-data-key',
				() =>
					provider.request('/api/patient/record', {
						context: serverContext,
						encryption: {
							enabled: true,
							key: secretKeyA,
							fields: ['medicalDiagnosis', 'prescriptionCode'],
							decryptOnSSR: false // Zero-trust SSR: Keep ciphertext in server memory and output
						}
					}),
				serverContext
			)

			// 1. Result returned on server remains encrypted
			expect(result.medicalDiagnosis.__encrypted).toBe(true)
			expect(result.prescriptionCode.__encrypted).toBe(true)

			// 2. Hydration payload stored in SSR context contains ciphertext
			const payloadData = serverContext.payload.data['patient-data-key']
			expect(payloadData).toBeDefined()
			expect(payloadData.medicalDiagnosis.__encrypted).toBe(true)
			expect(payloadData.prescriptionCode.__encrypted).toBe(true)

			// 3. Serialized HTML / SSR payload contains NO plaintext
			const serializedHtml = JSON.stringify(serverContext.payload.data)
			expect(serializedHtml).toContain('__encrypted')
			expect(serializedHtml).toContain('ciphertext')
			expect(serializedHtml).not.toContain('CONFIDENTIAL-HEALTH-CONDITION-ACUTE')
			expect(serializedHtml).not.toContain('RX-98765')
		})

		it('allows plaintext in SSR hydration payload only when decryptOnSSR is explicitly configured to true', async () => {
			const cipher = new CWebCryptoEncryptionProvider(secretKeyA)
			const sensitiveData = {
				id: 'rec-public-account',
				balance: 450000
			}

			const serverEnvelope = await cipher.encrypt(sensitiveData, { fields: ['balance'] })
			const mockFetch = vi.fn().mockResolvedValue(serverEnvelope)
			;(globalThis as any).$fetch = mockFetch

			const provider = new RequestProvider()
			const serverContext: any = {
				event: {
					node: {
						req: { headers: { host: 'localhost:3000' } }
					}
				},
				payload: { data: {} }
			}

			const result = await fetchWithSSR<any>(
				'account-balance-key',
				() =>
					provider.request('/api/account/balance', {
						context: serverContext,
						encryption: {
							enabled: true,
							key: secretKeyA,
							fields: ['balance'],
							decryptOnSSR: true // Explicitly permitted plaintext
						}
					}),
				serverContext
			)

			// Plaintext is allowed
			expect(result.balance).toBe(450000)
			const serializedHtml = JSON.stringify(serverContext.payload.data)
			expect(serializedHtml).toContain('450000')
		})
	})

	describe('Cross-Runtime SSR AAD Compatibility', () => {
		it('guarantees ciphertext encrypted on server decrypts on client and vice versa without AAD mismatch', async () => {
			const sharedKey = 'shared-cross-runtime-32-byte-key!'
			const record = {
				id: 'cross-runtime-rec-42',
				confidentialNote: 'Cross-runtime encryption test note'
			}

			const serverProvider = new RequestProvider()
			serverProvider.setEncryption({
				enabled: true,
				key: sharedKey,
				fields: ['confidentialNote'],
				aad: 'tenant:acme-corp'
			})

			const clientProvider = new RequestProvider()
			clientProvider.setEncryption({
				enabled: true,
				key: sharedKey,
				fields: ['confidentialNote'],
				aad: 'tenant:acme-corp'
			})

			// 1. Server encrypts (isServer: true)
			const cipherServer = (serverProvider as any).getCipherProvider({
				enabled: true,
				key: sharedKey,
				fields: ['confidentialNote'],
				aad: 'tenant:acme-corp'
			})

			const serverEncrypted = await cipherServer.encrypt(
				record,
				(serverProvider as any).buildEncryptionContext(
					{ enabled: true, key: sharedKey, fields: ['confidentialNote'], aad: 'tenant:acme-corp' },
					'/api/note',
					'POST',
					true // isServer: true
				)
			)

			expect(serverEncrypted.confidentialNote.__encrypted).toBe(true)

			// 2. Client decrypts (isServer: false)
			const cipherClient = (clientProvider as any).getCipherProvider({
				enabled: true,
				key: sharedKey,
				fields: ['confidentialNote'],
				aad: 'tenant:acme-corp'
			})

			const clientDecrypted = await cipherClient.decrypt(
				serverEncrypted,
				(clientProvider as any).buildEncryptionContext(
					{ enabled: true, key: sharedKey, fields: ['confidentialNote'], aad: 'tenant:acme-corp' },
					'/api/note',
					'POST',
					false // isServer: false
				)
			)

			expect(clientDecrypted.confidentialNote).toBe('Cross-runtime encryption test note')

			// 3. Client encrypts (isServer: false), server decrypts with decryptOnSSR: true (isServer: true)
			const clientEncrypted = await cipherClient.encrypt(
				{ id: 'client-rec-99', confidentialNote: 'Client to Server Secret' },
				(clientProvider as any).buildEncryptionContext(
					{ enabled: true, key: sharedKey, fields: ['confidentialNote'], aad: 'tenant:acme-corp' },
					'/api/note',
					'POST',
					false
				)
			)

			const serverDecrypted = await cipherServer.decrypt(
				clientEncrypted,
				(serverProvider as any).buildEncryptionContext(
					{ enabled: true, key: sharedKey, fields: ['confidentialNote'], aad: 'tenant:acme-corp' },
					'/api/note',
					'POST',
					true
				)
			)

			expect(serverDecrypted.confidentialNote).toBe('Client to Server Secret')
		})
	})

	describe('Server Application Cache Auth Guard', () => {
		it('blocks caching in shared CApplicationCache when cookie or Authorization header is present', async () => {
			const mockFetch = vi.fn().mockResolvedValue({ status: 'ok', time: Date.now() })
			;(globalThis as any).$fetch = mockFetch

			const appCache = CApplicationCache.getInstance()
			const cacheSetSpy = vi.spyOn(appCache, 'set')

			const provider = new RequestProvider(appCache, 60_000)

			const serverContextWithAuth = {
				event: {
					node: {
						req: {
							headers: {
								host: 'example.com',
								authorization: 'Bearer secret-user-jwt-123'
							}
						}
					},
					context: {}
				}
			}

			// 1. First authenticated request
			const res1 = await provider.request<any>('/api/user/private-data', {
				context: serverContextWithAuth,
				cacheStrategy: ECacheStrategy.Application,
				headers: {
					'Authorization': 'Bearer secret-user-jwt-123'
				}
			})
			expect(res1.status).toBe('ok')
			expect(mockFetch).toHaveBeenCalledTimes(1)

			// Assert that appCache.set was NEVER called due to hasCookieOrAuth guard
			expect(cacheSetSpy).not.toHaveBeenCalled()
			expect((CApplicationCache as any).storage.size).toBe(0)

			// 2. Second request to the same endpoint must bypass cache and hit network again
			await provider.request<any>('/api/user/private-data', {
				context: serverContextWithAuth,
				cacheStrategy: ECacheStrategy.Application,
				headers: {
					'Authorization': 'Bearer secret-user-jwt-123'
				}
			})
			expect(mockFetch).toHaveBeenCalledTimes(2)

			// 3. Repeat test with Cookie header instead of Authorization header
			const serverContextWithCookie = {
				event: {
					node: {
						req: {
							headers: {
								host: 'example.com',
								cookie: 'user_session=abc123xyz'
							}
						}
					},
					context: {}
				}
			}

			await provider.request<any>('/api/user/cookie-data', {
				context: serverContextWithCookie,
				cacheStrategy: ECacheStrategy.Application
			})
			expect(mockFetch).toHaveBeenCalledTimes(3)
			expect(cacheSetSpy).not.toHaveBeenCalled()
			expect((CApplicationCache as any).storage.size).toBe(0)

			// 4. Non-authenticated public request DOES write to CApplicationCache
			const serverContextPublic = {
				event: {
					node: {
						req: {
							headers: {
								host: 'example.com'
							}
						}
					},
					context: {}
				}
			}

			await provider.request<any>('/api/public-announcements', {
				context: serverContextPublic,
				cacheStrategy: ECacheStrategy.Application
			})
			expect(mockFetch).toHaveBeenCalledTimes(4)
			expect(cacheSetSpy).toHaveBeenCalledTimes(1)
			expect((CApplicationCache as any).storage.size).toBe(1)
		})
	})
})
