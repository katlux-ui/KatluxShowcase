import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useDemoCrypto } from '~/composables/useDemoCrypto'
import DemoCryptoNotice from '~/components/DemoCryptoNotice.vue'
import RequestEncryptionPage from '~/pages/providers/request/encryption.vue'
import {
	DEMO_SESSION_COOKIE_NAME,
	issueDemoSessionToken,
	verifyDemoSessionToken
} from '~/server/utils/demoCrypto'
import demoCryptoSessionHandler from '~/server/api/demoCryptoSession.get'
import encryptedDataListHandler from '~/server/api/encryptedDataList.get'

const SHOWCASE_ROOT = resolve(__dirname, '../../apps/showcase')

describe('BUG-079: Showcase Demo Secrets, Public RuntimeConfig Isolation & SSR Hydration', () => {
	beforeEach(() => {
		useDemoCrypto().resetClientKey()
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	describe('1. Public runtimeConfig isolation', () => {
		it('removes demoCrypto passphrases from runtimeConfig.public in apps/showcase/nuxt.config.ts', () => {
			const nuxtConfigSrc = readFileSync(resolve(SHOWCASE_ROOT, 'nuxt.config.ts'), 'utf8')
			expect(nuxtConfigSrc).not.toContain('demoCrypto')
			expect(nuxtConfigSrc).not.toContain('clientPassphrase')
			expect(nuxtConfigSrc).not.toContain('serverPassphrase')
			expect(nuxtConfigSrc).not.toContain('katlux-client-secret-passphrase-32ch')
			expect(nuxtConfigSrc).not.toContain('katlux-demo-aes-256-secret-passphrase')
			expect(nuxtConfigSrc).not.toContain('katlux-demo-hmac-blind-index-key-32ch')
		})

		it('BUG-115: eliminates all static passphrases from client-imported config/demoCrypto.ts and useDemoCrypto.ts', () => {
			const configSrc = readFileSync(resolve(SHOWCASE_ROOT, 'config/demoCrypto.ts'), 'utf8')
			const composableSrc = readFileSync(resolve(SHOWCASE_ROOT, 'composables/useDemoCrypto.ts'), 'utf8')
			const serverUtilsSrc = readFileSync(resolve(SHOWCASE_ROOT, 'server/utils/demoCrypto.ts'), 'utf8')

			const forbiddenLiterals = [
				'katlux-client-secret-passphrase-32ch',
				'katlux-demo-aes-256-secret-passphrase',
				'katlux-demo-hmac-blind-index-key-32ch',
				'legacy-db-passphrase-32chars!',
				'machine-generated-secret-key',
				'getDemoCryptoConfig',
				'getServerDemoKey',
			]

			for (const literal of forbiddenLiterals) {
				expect(configSrc).not.toContain(literal)
				expect(composableSrc).not.toContain(literal)
			}

			expect(serverUtilsSrc).toContain('DEMO_SERVER_PASSPHRASE')
			expect(serverUtilsSrc).toContain('DEMO_HMAC_KEY')
		})
	})

	describe('2. useDemoCrypto() client-only ephemeral key management', () => {
		it('throws when getClientKey() or createEphemeralKey() is invoked during SSR (negative case)', () => {
			const originalWindow = globalThis.window
			try {
				vi.stubGlobal('window', undefined)
				const { getClientKey, createEphemeralKey } = useDemoCrypto()
				expect(() => getClientKey()).toThrow(/client context/i)
				expect(() => createEphemeralKey()).toThrow(/client context/i)
			} finally {
				vi.stubGlobal('window', originalWindow)
			}
		})

		it('lazily generates and caches a 32-char hex ephemeral client key in browser memory (positive case)', () => {
			const { getClientKey, createEphemeralKey, resetClientKey } = useDemoCrypto()
			const key1 = getClientKey()
			const key2 = getClientKey()
			expect(key1).toMatch(/^[0-9a-f]{32}$/)
			expect(key2).toBe(key1)

			const fresh = createEphemeralKey()
			expect(fresh).toMatch(/^[0-9a-f]{32}$/)
			expect(fresh).not.toBe(key1)

			resetClientKey()
			const keyAfterReset = getClientKey()
			expect(keyAfterReset).toMatch(/^[0-9a-f]{32}$/)
			expect(keyAfterReset).not.toBe(key1)
		})

		it('works with CFlatClientDataProvider to encrypt at rest in allData and decrypt pageData', async () => {
			const { getClientKey } = useDemoCrypto()
			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 5,
				encryption: {
					enabled: true,
					key: () => getClientKey(),
					fields: ['secret']
				}
			})

			await provider.setData([
				{ id: 1, name: 'Row 1', secret: 'top-secret-alpha' },
				{ id: 2, name: 'Row 2', secret: 'top-secret-beta' }
			])

			const rawStored = provider.allData[0] as any
			expect(rawStored.secret.__encrypted).toBe(true)
			expect((provider.pageData[0] as any).secret).toBe('top-secret-alpha')
		})
	})

	describe('3. SSR deterministic render & client-mount key generation in encryption.vue', () => {
		const pageStubs = {
			KTabs: { template: '<div><slot /></div>' },
			KTabItem: { template: '<div><slot /></div>' },
			ShowcaseViewer: { template: '<div><slot name="showcase" /><slot name="code" /></div>' },
			CodeBlock: { template: '<pre><slot /></pre>' },
			KGrid: { template: '<div><slot /></div>' },
			KPanel: { template: '<div><slot name="header" /><slot /></div>' },
			KTextbox: {
				props: ['modelValue', 'label'],
				template: '<input :data-label="label" :value="modelValue" />'
			},
			KButton: {
				props: ['type', 'disabled'],
				template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>'
			},
			NuxtLink: { template: '<a><slot /></a>' }
		}

		it('renders deterministic empty secretKey during SSR (no random key in SSR HTML)', async () => {
			const originalWindow = globalThis.window
			try {
				vi.stubGlobal('window', undefined)
				const app = createSSRApp({
					render: () => h(RequestEncryptionPage)
				})
				app.config.globalProperties.$t = (k: string) => k
				for (const [name, comp] of Object.entries(pageStubs)) {
					app.component(name, comp as any)
				}
				const ssrHtml1 = await renderToString(app)

				const app2 = createSSRApp({
					render: () => h(RequestEncryptionPage)
				})
				app2.config.globalProperties.$t = (k: string) => k
				for (const [name, comp] of Object.entries(pageStubs)) {
					app2.component(name, comp as any)
				}
				const ssrHtml2 = await renderToString(app2)

				// Both SSR renders must be 100% identical (no random key embedded during setup)
				expect(ssrHtml1).toBe(ssrHtml2)
				// Allow Vue scoped-style data-v-* attributes while verifying the SSR value attribute is strictly empty
				expect(ssrHtml1).toMatch(/<input data-label="Secret Key \/ Passphrase" value(?: data-v-[a-z0-9]+)*>/i)
				expect(ssrHtml1).not.toMatch(/<input data-label="Secret Key \/ Passphrase"[^>]*value="[^"]+"/i)
			} finally {
				vi.stubGlobal('window', originalWindow)
			}
		})

		it('generates ephemeral tenant key on client mount and encrypts/decrypts round-trip', async () => {
			const wrapper = mount(RequestEncryptionPage, {
				global: {
					stubs: pageStubs
				}
			})

			try {
				await wrapper.vm.$nextTick()
				const keyInput = wrapper.find('input[data-label="Secret Key / Passphrase"]')
				const initialKey = (keyInput.element as HTMLInputElement).value
				expect(initialKey).toMatch(/^[0-9a-f]{32}$/)

				// Encrypt and decrypt round-trip
				const buttons = wrapper.findAll('button')
				await buttons[0].trigger('click')
				await vi.waitFor(() => {
					expect(wrapper.text()).toContain('Encrypted Envelope')
					expect((buttons[1].element as HTMLButtonElement).disabled).toBe(false)
				}, { timeout: 5000 })

				await buttons[1].trigger('click')
				await vi.waitFor(() => {
					expect(wrapper.text()).toContain('Global Logistics Corp')
				}, { timeout: 5000 })

				// Regenerating key produces a distinct 32-char hex key
				await buttons[2].trigger('click')
				await wrapper.vm.$nextTick()
				const regeneratedKey = (keyInput.element as HTMLInputElement).value
				expect(regeneratedKey).toMatch(/^[0-9a-f]{32}$/)
				expect(regeneratedKey).not.toBe(initialKey)
			} finally {
				wrapper.unmount()
			}
		})
	})

	describe('4. DemoCryptoNotice & Showcase page hygiene', () => {
		it('renders production security notice for both client and server demo modes', () => {
			const clientNotice = mount(DemoCryptoNotice)
			expect(clientNotice.text()).toContain('Production Security Notice')
			expect(clientNotice.text()).toContain('useDemoCrypto()')
			expect(clientNotice.text()).toContain('must NEVER be used in production')

			const serverNotice = mount(DemoCryptoNotice, { props: { mode: 'server' } })
			expect(serverNotice.text()).toContain('Production Security Notice')
			expect(serverNotice.text()).toContain('/api/encryptedDataList')
			expect(serverNotice.text()).toContain('runtimeConfig.public')
		})

		it('removes static passphrase imports across all 9 component demo pages and fixes public runtimeConfig examples', () => {
			const componentPages = [
				'pages/components/combobox.vue',
				'pages/components/composite-input.vue',
				'pages/components/dataIterator.vue',
				'pages/components/datatable.vue',
				'pages/components/gantt.vue',
				'pages/components/pagination.vue',
				'pages/components/tree.vue',
				'pages/components/treepicker.vue',
				'pages/components/treeview.vue'
			]

			for (const relPath of componentPages) {
				const content = readFileSync(resolve(SHOWCASE_ROOT, relPath), 'utf8')
				expect(content, `${relPath} still references DEMO_CLIENT_PASSPHRASE`).not.toContain('DEMO_CLIENT_PASSPHRASE')
				expect(content, `${relPath} still references DEMO_SERVER_PASSPHRASE`).not.toContain('DEMO_SERVER_PASSPHRASE')
				expect(content, `${relPath} should use useDemoCrypto`).toContain('useDemoCrypto')
				expect(content, `${relPath} should render DemoCryptoNotice`).toContain('DemoCryptoNotice')
			}

			const optionsDoc = readFileSync(resolve(SHOWCASE_ROOT, 'pages/providers/interfaces/IProviderEncryptionOptions.vue'), 'utf8')
			expect(optionsDoc).not.toContain('useRuntimeConfig().public.dataEncryptionKey')
			expect(optionsDoc).not.toContain('useRuntimeConfig().public.hmacIndexKey')
			expect(optionsDoc).not.toContain('DEMO_CLIENT_PASSPHRASE')
		})

		it('keeps provider skill documentation free of public runtimeConfig secret keys and shows secure key provisioning', () => {
			const skillProvidersDir = resolve(__dirname, '../../.agents/skills/katlux-providers/providers')
			const encryptionSkillDocs = [
				'encryption-field-level.md',
				'encryption-symmetric.md',
				'CAPIFlatServerDataProvider.md',
				'encryption.md'
			]

			for (const fileName of encryptionSkillDocs) {
				const content = readFileSync(resolve(skillProvidersDir, fileName), 'utf8')
				expect(content, `${fileName} must not reference useRuntimeConfig().public.dataEncryptionKey`).not.toContain('useRuntimeConfig().public.dataEncryptionKey')
				expect(content, `${fileName} must not reference useRuntimeConfig().public.blindIndexHmacKey`).not.toContain('useRuntimeConfig().public.blindIndexHmacKey')
			}

			for (const fileName of ['encryption-field-level.md', 'encryption-symmetric.md', 'CAPIFlatServerDataProvider.md']) {
				const content = readFileSync(resolve(skillProvidersDir, fileName), 'utf8')
				expect(content, `${fileName} should document server-only useRuntimeConfig().dataEncryptionKey`).toContain('useRuntimeConfig().dataEncryptionKey')
				expect(content, `${fileName} should document a secure session/KMS key-provisioning callback`).toMatch(/getSessionKey\(\)|fetchSessionKey\(\)|getUnwrappedAccountDataKey\(\)/)
			}
		})
	})

	describe('5. Server demoCryptoSession & runtime-ephemeral session token hygiene', () => {
		it('removes static session tokens, misleading ephemeral handshake claims, and internal task comments from server demo crypto files', () => {
			const serverUtilsSrc = readFileSync(resolve(SHOWCASE_ROOT, 'server/utils/demoCrypto.ts'), 'utf8')
			const sessionEndpointSrc = readFileSync(resolve(SHOWCASE_ROOT, 'server/api/demoCryptoSession.get.ts'), 'utf8')

			for (const forbidden of [
				'DEMO_SESSION_TOKEN',
				'katlux-demo-session-v1',
				'Ephemeral session key handshake',
				'BUG-115',
				'TASK-151',
			]) {
				expect(serverUtilsSrc).not.toContain(forbidden)
				expect(sessionEndpointSrc).not.toContain(forbidden)
			}
		})

		it('issues unique per-session tokens in demoCryptoSession.get and enforces cryptographic verification in encryptedDataList.get', async () => {
			const createEvent = (headers?: Record<string, string>) => {
				const resHeaders: Record<string, string | string[]> = {}
				return {
					node: {
						req: { url: '/api/encryptedDataList?pageNumber=1&pageSize=5', headers },
						res: {
							getHeader: (name: string) => resHeaders[name.toLowerCase()],
							setHeader: (name: string, val: string | string[]) => {
								resHeaders[name.toLowerCase()] = val
							}
						}
					}
				}
			}

			const sessionEvent = createEvent()
			const sessionPayload = await demoCryptoSessionHandler(sessionEvent as unknown as Parameters<typeof demoCryptoSessionHandler>[0]) as Record<string, unknown>
			expect(sessionPayload.mode).toBe('public-sandbox-fixture')
			expect(sessionPayload.ephemeral).toBe(false)
			expect(sessionPayload.sessionToken).toBeUndefined()

			const rawSetCookie = sessionEvent.node.res.getHeader('set-cookie')
			const cookieStr = Array.isArray(rawSetCookie) ? rawSetCookie[0] : String(rawSetCookie ?? '')
			const issuedToken = cookieStr.split(';')[0].slice(`${DEMO_SESSION_COOKIE_NAME}=`.length)
			expect(await verifyDemoSessionToken(issuedToken)).toBe(true)

			// Valid session receives rowCount
			const validRes = await encryptedDataListHandler(
				createEvent({ cookie: `${DEMO_SESSION_COOKIE_NAME}=${issuedToken}` }) as unknown as Parameters<typeof encryptedDataListHandler>[0]
			) as { rowCount?: number; rows: unknown[] }
			expect(validRes.rowCount).toBe(100)
			expect(validRes.rows).toHaveLength(5)

			// Static/tampered/expired session tokens are rejected without leaking rowCount
			const expiredToken = await issueDemoSessionToken(-500)
			for (const rejected of ['katlux-demo-session-v1', `${issuedToken}tamper`, expiredToken]) {
				const rejectedRes = await encryptedDataListHandler(
					createEvent({ cookie: `${DEMO_SESSION_COOKIE_NAME}=${rejected}` }) as unknown as Parameters<typeof encryptedDataListHandler>[0]
				) as { rowCount?: number; rows: unknown[] }
				expect(rejectedRes.rowCount).toBeUndefined()
				expect(rejectedRes.rows).toHaveLength(5)
			}
		})
	})
})
