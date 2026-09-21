import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPIFlatClientDataProvider } from './CAPIFlatClientDataProvider'
import { CAPITreeClientDataProvider } from './CAPITreeClientDataProvider'
import { CWebCryptoEncryptionProvider } from '../EncryptionProvider/CWebCryptoEncryptionProvider'
import { RequestProvider } from '../RequestProvider/RequestProvider'

describe('DataProvider Encryption & SSR Hydration Tests', () => {
	const secretKey = 'dataProvider-encryption-key-32b!'
	const cryptoProvider = new CWebCryptoEncryptionProvider(secretKey)

	beforeEach(() => {
		;(RequestProvider.prototype as any)._useRealRequest = true
		;(RequestProvider as any).requestsInFlight = new Map()
		;(RequestProvider as any).requestQueue = []
		;(RequestProvider as any).executing = false
	})

	afterEach(() => {
		delete (RequestProvider.prototype as any)._useRealRequest
	})

	it('initializes CAPIFlatClientDataProvider with encryption and loads decrypted rows from API', async () => {
		const rawCustomers = [
			{ id: 1, name: 'Customer Alpha', balance: 1000 },
			{ id: 2, name: 'Customer Beta', balance: 2500 }
		]
		const encryptedEnvelope = await cryptoProvider.encrypt(rawCustomers)

		const mockFetch = vi.fn().mockResolvedValue(encryptedEnvelope)
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey
			}
		})

		await provider.setAPIUrl('/api/customers')

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(provider.rowCount).toBe(2)
		expect(provider.pageData[0].name).toBe('Customer Alpha')
		expect(provider.pageData[1].name).toBe('Customer Beta')
	})

	it('defers decryption to client hydration when SSR preserved ciphertext (decryptOnSSR: false)', async () => {
		const sensitiveLedgerRows = [
			{ id: 101, transaction: 'Invoice #101', amount: 45000 },
			{ id: 102, transaction: 'Payment #102', amount: 12000 }
		]
		// The ciphertext generated during SSR and preserved in SSR payload
		const encryptedSSRData = await cryptoProvider.encrypt({ rows: sensitiveLedgerRows, rowCount: 2 })

		// Mock context where SSR payload contains the raw encrypted payload
		const mockContext = {
			payload: {
				data: {
					'/api/ledger': encryptedSSRData
				}
			}
		}

		// Mock fetch should NOT be called because data is resolved from SSR payload
		const mockFetch = vi.fn()
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			context: mockContext,
			contextKey: '/api/ledger',
			initialLoad: true,
			SSR: true,
			encryption: {
				enabled: true,
				key: secretKey,
				decryptOnSSR: false // Demonstrates server left it encrypted
			}
		})

		// Client hydrates using setAPIUrl / refreshData
		await provider.setAPIUrl('/api/ledger')

		expect(mockFetch).not.toHaveBeenCalled()
		// Client must have decrypted the SSR data upon hydration
		expect(provider.rowCount).toBe(2)
		expect(provider.pageData[0].transaction).toBe('Invoice #101')
		expect(provider.pageData[0].amount).toBe(45000)
		expect(provider.pageData[1].transaction).toBe('Payment #102')
	})

	it('encrypts mutation payloads when creating a record via provider.create()', async () => {
		let capturedFetchOptions: any = null
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			capturedFetchOptions = opts
			return Promise.resolve({ item: { id: 999, name: 'Encrypted Record' } })
		})
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			encryption: {
				enabled: true,
				key: secretKey
			}
		})
		provider.apiUrl = '/api/records'

		const newRecord = { name: 'Encrypted Record', secretValue: 'TOP-SECRET' }
		await provider.create(newRecord)

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(capturedFetchOptions.method).toBe('POST')
		expect(capturedFetchOptions.body.__encrypted).toBe(true)

		// Verify the payload sent is valid ciphertext
		const decrypted = await cryptoProvider.decrypt(capturedFetchOptions.body)
		expect(decrypted).toEqual(newRecord)
	})

	it('supports CAPITreeClientDataProvider with encryption and hierarchical datasets', async () => {
		const treeNodes = [
			{
				id: 1,
				name: 'Parent Node',
				children: [
					{ id: 2, name: 'Child Node A' },
					{ id: 3, name: 'Child Node B' }
				]
			}
		]
		const encryptedEnvelope = await cryptoProvider.encrypt(treeNodes)

		const mockFetch = vi.fn().mockResolvedValue(encryptedEnvelope)
		;(globalThis as any).$fetch = mockFetch

		const treeProvider = new CAPITreeClientDataProvider({
			idKey: 'id',
			encryption: {
				enabled: true,
				key: secretKey
			}
		})

		await treeProvider.setAPIUrl('/api/tree-data')

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(treeProvider.allData.length).toBe(1)
		expect(treeProvider.allData[0].name).toBe('Parent Node')
		expect(treeProvider.allData[0].children.length).toBe(2)
	})
})
