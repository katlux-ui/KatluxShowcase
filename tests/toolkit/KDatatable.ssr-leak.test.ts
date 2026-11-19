import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import KDatatableDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue'
import { CAPIFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider'
import { CWebCryptoEncryptionProvider } from '../../packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider'

describe('BUG-036: SSR HTML Plaintext Leak Guard (decryptOnSSR: false)', () => {
	const secretKey = '01234567890123456789012345678901' // 32 bytes
	let cipher: CWebCryptoEncryptionProvider

	beforeEach(() => {
		vi.restoreAllMocks()
		cipher = new CWebCryptoEncryptionProvider(secretKey)
		delete (globalThis as any).$fetch
	})

	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
		delete (globalThis as any).$fetch
	})

	function createDatatableSSRApp(provider: CAPIFlatClientDataProvider, visibleFields: string[]) {
		const app = createSSRApp({
			render() {
				return h(KDatatableDefault, {
					dataProvider: provider,
					visibleFields,
					rowActions: [],
					bulkActions: [],
					selectedRows: [],
					selectAll: false,
					virtualScroll: false
				})
			}
		})

		// Register child component stubs for SSR rendering
		app.component('KGrid', { template: '<div class="k-grid"><slot /></div>' })
		app.component('KLoader', { template: '<div class="k-loader"></div>' })
		app.component('KCheckbox', { template: '<input type="checkbox" />' })
		app.component('KTooltip', { template: '<div><slot /></div>' })
		app.component('KButton', { template: '<button><slot /></button>' })
		app.component('KIcon', { template: '<i />' })
		app.component('KBulkActions', { template: '<div class="k-bulk-actions"></div>' })
		app.component('KPagination', { template: '<div class="k-pagination"></div>' })

		return app
	}

	it('ensures SSR-rendered HTML wire string contains zero decrypted plaintext values when decryptOnSSR: false', async () => {
		const secretDiagnosis = 'CONFIDENTIAL-DIAGNOSIS-ACUTE-CARDIAC-999'
		const secretPrescription = 'RX-CONTROLLED-SUBSTANCE-ALPHA-42'

		// Prepare row data encrypted at field level
		const plaintextRow = {
			id: 'pat-100',
			patientName: 'Jane Doe',
			medicalDiagnosis: secretDiagnosis,
			prescriptionCode: secretPrescription
		}

		const encryptedMedical = await cipher.encrypt(secretDiagnosis)
		const encryptedRx = await cipher.encrypt(secretPrescription)

		const encryptedApiResponse = {
			rows: [
				{
					id: 'pat-100',
					patientName: 'Jane Doe',
					medicalDiagnosis: encryptedMedical,
					prescriptionCode: encryptedRx
				}
			],
			rowCount: 1
		}

		// 1. Enter SSR/Server environment (simulate Node/Nitro where typeof window === 'undefined')
		vi.stubGlobal('window', undefined)
		expect(typeof window).toBe('undefined')

		const mockContext: any = {
			event: { node: { req: { headers: { host: 'localhost:3000' } } } },
			payload: { data: {} }
		}

		const mockFetch = vi.fn().mockResolvedValue(encryptedApiResponse)
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			apiUrl: '/api/patient/secure-records',
			contextKey: 'patient-ssr-key',
			context: mockContext,
			SSR: true,
			initialLoad: true,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['medicalDiagnosis', 'prescriptionCode'],
				decryptOnSSR: false // Critical: Zero-trust SSR disallows plaintext rendering
			}
		})

		// Execute provider refresh in SSR context
		await provider.refreshData()

		// Provider pageData must retain ciphertext envelopes, NOT decrypted plaintext
		expect(provider.pageData.length).toBe(1)
		expect(provider.pageData[0].medicalDiagnosis.__encrypted).toBe(true)
		expect(provider.pageData[0].prescriptionCode.__encrypted).toBe(true)

		// 2. Render Vue SSR component to HTML wire string
		const app = createDatatableSSRApp(provider, ['id', 'patientName', 'medicalDiagnosis', 'prescriptionCode'])
		const html = await renderToString(app)

		// 3. Acceptance Criteria: generated HTML wire string MUST NOT leak sensitive plaintext
		expect(html).not.toContain(secretDiagnosis)
		expect(html).not.toContain(secretPrescription)
		// Patient name (unencrypted identity field) should be visible
		expect(html).toContain('Jane Doe')
	})

	it('permits plaintext in SSR HTML string only when decryptOnSSR is explicitly configured to true', async () => {
		const secretDiagnosis = 'AUTHORIZED-SSR-PLAINTEXT-DIAGNOSIS'
		const secretPrescription = 'RX-PERMITTED-SSR-CODE'

		const encryptedMedical = await cipher.encrypt(secretDiagnosis)
		const encryptedRx = await cipher.encrypt(secretPrescription)

		const encryptedApiResponse = {
			rows: [
				{
					id: 'pat-200',
					patientName: 'John Smith',
					medicalDiagnosis: encryptedMedical,
					prescriptionCode: encryptedRx
				}
			],
			rowCount: 1
		}

		// Simulate SSR environment
		vi.stubGlobal('window', undefined)
		expect(typeof window).toBe('undefined')

		const mockContext: any = {
			event: { node: { req: { headers: { host: 'localhost:3000' } } } },
			payload: { data: {} }
		}

		const mockFetch = vi.fn().mockResolvedValue(encryptedApiResponse)
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			apiUrl: '/api/patient/secure-records',
			contextKey: 'patient-ssr-key-2',
			context: mockContext,
			SSR: true,
			initialLoad: true,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['medicalDiagnosis', 'prescriptionCode'],
				decryptOnSSR: true, // Explicit permission to decrypt in SSR HTML
				allowUnboundAadFallback: true
			}
		})

		await provider.refreshData()

		// When decryptOnSSR: true, provider decrypts on server
		expect(provider.pageData[0].medicalDiagnosis).toBe(secretDiagnosis)
		expect(provider.pageData[0].prescriptionCode).toBe(secretPrescription)

		const app = createDatatableSSRApp(provider, ['id', 'patientName', 'medicalDiagnosis', 'prescriptionCode'])
		const html = await renderToString(app)

		// Plaintext is rendered into HTML wire
		expect(html).toContain(secretDiagnosis)
		expect(html).toContain(secretPrescription)
	})
})
