import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { CAPIFlatClientDataProvider } from '#providers/DataProvider/CAPIFlatClientDataProvider'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'
import { CAPITreeClientDataProvider } from '#providers/DataProvider/CAPITreeClientDataProvider'
import { CFlatServerDataProvider } from '#providers/DataProvider/CFlatServerDataProvider'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'
import { CTreeServerDataProvider } from '#providers/DataProvider/CTreeServerDataProvider'
import { CAPITreeServerDataProvider } from '#providers/DataProvider/CAPITreeServerDataProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { isDataEncrypted } from '#providers/DataProvider/AAPIDataProvider'
import { ECacheStrategy } from '#providers/types'
import { CMemoryCache } from '#providers/CacheProvider/CMemoryCache'

class MockStorage implements Storage {
	private store = new Map<string, string>()
	get length() { return this.store.size }
	clear() { this.store.clear() }
	getItem(key: string) { return this.store.get(key) ?? null }
	key(index: number) { return [...this.store.keys()][index] ?? null }
	removeItem(key: string) { this.store.delete(key) }
	setItem(key: string, value: string) { this.store.set(key, String(value)) }
}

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
				key: secretKey,
				kid: 'test-kid'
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
				key: secretKey,
				kid: 'test-kid'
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
				key: secretKey,
				kid: 'test-kid'
			}
		})

		await treeProvider.setAPIUrl('/api/tree-data')

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(treeProvider.allData.length).toBe(1)
		expect(treeProvider.allData[0].name).toBe('Parent Node')
		expect((treeProvider.allData[0].children as unknown[]).length).toBe(2)
	})

	it('encrypts mutation payloads when updating an existing record via provider.update()', async () => {
		let capturedFetchOptions: any = null
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			capturedFetchOptions = opts
			return Promise.resolve({ item: { id: 101, name: 'Updated Record' } })
		})
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			encryption: {
				enabled: true,
				key: secretKey,
				kid: 'test-kid'
			}
		})
		provider.apiUrl = '/api/records'

		const updatedRecord = { id: 101, name: 'Updated Record', sensitiveData: 'VIP-CONFIDENTIAL' }
		await provider.update(updatedRecord)

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(capturedFetchOptions.method).toBe('PUT')
		expect(capturedFetchOptions.body.__encrypted).toBe(true)

		const decrypted = await cryptoProvider.decrypt(capturedFetchOptions.body)
		expect(decrypted).toEqual(updatedRecord)
	})

	it('handles encrypted empty datasets cleanly without errors', async () => {
		const emptyDataset = { rows: [], rowCount: 0 }
		const encryptedEnvelope = await cryptoProvider.encrypt(emptyDataset)

		const mockFetch = vi.fn().mockResolvedValue(encryptedEnvelope)
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			encryption: {
				enabled: true,
				key: secretKey,
				kid: 'test-kid'
			}
		})

		await provider.setAPIUrl('/api/empty')
		expect(provider.rowCount).toBe(0)
		expect(provider.pageData).toEqual([])
	})

	it('supports runtime key rotation via setEncryption()', async () => {
		const oldKey = 'old-master-key-32-characters-v1!'
		const newKey = 'new-master-key-32-characters-v2!'

		const cryptoOld = new CWebCryptoEncryptionProvider(oldKey)
		const cryptoNew = new CWebCryptoEncryptionProvider(newKey)

		// 1. Initial load with old key
		const dataV1 = [{ id: 1, title: 'Old Data' }]
		const mockFetch = vi.fn().mockResolvedValueOnce(await cryptoOld.encrypt(dataV1))
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			encryption: {
				enabled: true,
				key: oldKey,
				kid: 'v1'
			}
		})
		await provider.setAPIUrl('/api/items')
		expect(provider.pageData[0].title).toBe('Old Data')

		// 2. Rotate to new key at runtime
		provider.setEncryption({
			enabled: true,
			key: newKey,
			kid: 'v2'
		})

		const dataV2 = [{ id: 2, title: 'New Rotated Data' }]
		mockFetch.mockResolvedValueOnce(await cryptoNew.encrypt(dataV2))

		await provider.refreshData({ disableCache: true })
		expect(provider.pageData[0].title).toBe('New Rotated Data')
	})

	it('Pass 7: supports encryption configuration on CAPIFlatServerDataProvider and CAPITreeServerDataProvider', async () => {
		const serverFlat = new CAPIFlatServerDataProvider({
			encryption: { enabled: true, key: secretKey, kid: 'test-kid' }
		})
		expect(serverFlat.encryption?.enabled).toBe(true)
		expect(serverFlat.requestProvider.encryption?.enabled).toBe(true)

		serverFlat.setEncryption({ enabled: true, key: 'rotated-server-key-32-chars!!', kid: 'test-kid-2' })
		expect(serverFlat.encryption?.key).toBe('rotated-server-key-32-chars!!')
		expect(serverFlat.requestProvider.encryption?.key).toBe('rotated-server-key-32-chars!!')

		serverFlat.clearEncryption()
		expect(serverFlat.encryption).toBeUndefined()
		expect(serverFlat.requestProvider.encryption).toBeUndefined()

		const serverTree = new CAPITreeServerDataProvider({
			encryption: { enabled: true, key: secretKey, kid: 'test-kid' }
		})
		expect(serverTree.encryption?.enabled).toBe(true)
		expect(serverTree.requestProvider.encryption?.enabled).toBe(true)

		serverTree.setEncryption({ enabled: true, key: 'rotated-server-tree-key-32b!', kid: 'test-kid-3' })
		expect(serverTree.encryption?.key).toBe('rotated-server-tree-key-32b!')
		expect(serverTree.requestProvider.encryption?.key).toBe('rotated-server-tree-key-32b!')

		serverTree.clearEncryption()
		expect(serverTree.encryption).toBeUndefined()
		expect(serverTree.requestProvider.encryption).toBeUndefined()
	})

	it('strictly respects fields whitelist: encrypts only specified fields while leaving unlisted fields (such as identity keys) in plaintext', async () => {
		const customerRecord = {
			id: 101,
			_id: 'mongo-id-101',
			uuid: '550e8400-e29b-41d4-a716-446655440000',
			customId: 'CUST-001',
			name: 'John',
			surname: 'Doe',
			publicStatus: 'active'
		}

		// Encrypt with whitelist fields: only 'name' and 'surname'
		const encrypted = await cryptoProvider.encrypt(customerRecord, {
			fields: ['name', 'surname']
		})

		// Unlisted fields (including id, _id, uuid, customId, publicStatus) remain plaintext
		expect(encrypted.id).toBe(101)
		expect(encrypted._id).toBe('mongo-id-101')
		expect(encrypted.uuid).toBe('550e8400-e29b-41d4-a716-446655440000')
		expect(encrypted.customId).toBe('CUST-001')
		expect(encrypted.publicStatus).toBe('active')

		// Specified fields MUST be encrypted envelopes
		expect(encrypted.name.__encrypted).toBe(true)
		expect(encrypted.surname.__encrypted).toBe(true)

		// Decrypt restores only specified fields
		const decrypted = await cryptoProvider.decrypt(encrypted, {
			fields: ['name', 'surname']
		})

		expect(decrypted.id).toBe(101)
		expect(decrypted.customId).toBe('CUST-001')
		expect(decrypted.name).toBe('John')
		expect(decrypted.surname).toBe('Doe')
	})

	it('retains ciphertext in allData and lazily decrypts only active pageData on loadPageData()', async () => {
		await cryptoProvider.warmupKey()
		// 6 customer rows
		const customers = Array.from({ length: 6 }, (_, i) => ({
			id: i + 1,
			name: `Customer ${i + 1}`,
			surname: `Surname ${i + 1}`,
			role: 'user'
		}))

		// Encrypt only name and surname across rows
		const encryptedCustomers = await cryptoProvider.encrypt(customers, {
			fields: ['name', 'surname']
		})

		// Verify API response has plaintext IDs and encrypted name/surname
		expect(encryptedCustomers[0].id).toBe(1)
		expect(encryptedCustomers[0].name.__encrypted).toBe(true)
		expect(encryptedCustomers[0].surname.__encrypted).toBe(true)

		const mockFetch = vi.fn().mockResolvedValue(encryptedCustomers)
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 3, // 3 rows per page => 2 pages
			encryption: {
				enabled: true,
				key: secretKey,
				kid: 'test-kid',
				fields: ['name', 'surname']
			}
		})

		await provider.setAPIUrl('/api/lazy-customers')

		// allData has all 6 records
		expect(provider.allData.length).toBe(6)

		// CRITICAL: allData rows MUST retain ciphertext in memory!
		expect((provider.allData[0].name as { __encrypted?: boolean }).__encrypted).toBe(true)
		expect((provider.allData[0].surname as { __encrypted?: boolean }).__encrypted).toBe(true)
		expect((provider.allData[3].name as { __encrypted?: boolean }).__encrypted).toBe(true)

		// ONLY pageData (page 1, rows 1-3) is decrypted!
		expect(provider.pageData.length).toBe(3)
		expect(provider.pageData[0].id).toBe(1)
		expect(provider.pageData[0].name).toBe('Customer 1')
		expect(provider.pageData[0].surname).toBe('Surname 1')
		expect(provider.pageData[2].id).toBe(3)
		expect(provider.pageData[2].name).toBe('Customer 3')

		// Navigate to Page 2
		provider.setCurrentPage(2)
		await provider.loadPageData()

		// allData still retains ciphertext!
		expect((provider.allData[3].name as { __encrypted?: boolean }).__encrypted).toBe(true)

		// pageData now has decrypted rows for Page 2 (rows 4-6)
		expect(provider.pageData.length).toBe(3)
		expect(provider.pageData[0].id).toBe(4)
		expect(provider.pageData[0].name).toBe('Customer 4')
		expect(provider.pageData[0].surname).toBe('Surname 4')
	})

	it('supports fields whitelist parameter encrypting only specified fields while leaving unlisted fields in plaintext', async () => {
		const record = {
			id: 1,
			name: 'Alice',
			surname: 'Smith',
			tenantId: 'TENANT-99',
			internalNote: 'CONFIDENTIAL'
		}

		// Encrypt with whitelist fields: only 'name', 'surname', 'internalNote'
		const encrypted = await cryptoProvider.encrypt(record, {
			fields: ['name', 'surname', 'internalNote']
		})

		// Unlisted fields (id and tenantId) remain plaintext
		expect(encrypted.id).toBe(1)
		expect(encrypted.tenantId).toBe('TENANT-99')

		// other fields are encrypted
		expect(encrypted.name.__encrypted).toBe(true)
		expect(encrypted.surname.__encrypted).toBe(true)
		expect(encrypted.internalNote.__encrypted).toBe(true)

		// Decrypt restores values
		const decrypted = await cryptoProvider.decrypt(encrypted, {
			fields: ['name', 'surname', 'internalNote']
		})
		expect(decrypted.name).toBe('Alice')
		expect(decrypted.surname).toBe('Smith')
		expect(decrypted.internalNote).toBe('CONFIDENTIAL')
		expect(decrypted.id).toBe(1)
		expect(decrypted.tenantId).toBe('TENANT-99')
	})

	it('handles circular references in isDataEncrypted cleanly without stack overflow', () => {
		const circular: any = { id: 1, title: 'Circular Node' }
		circular.child = circular

		expect(() => isDataEncrypted(cryptoProvider, circular)).not.toThrow()
		expect(isDataEncrypted(cryptoProvider, circular)).toBe(false)
	})

	it('respects active filters and properly awaits pageData decryption on onDataReceived (BUG-1 & BUG-3)', async () => {
		const rawRows = [
			{ id: 1, name: 'Alice In Wonderland', category: 'books' },
			{ id: 2, name: 'Bob The Builder', category: 'shows' },
			{ id: 3, name: 'Charlie and Chocolate Factory', category: 'books' }
		]
		const encryptedRows = await cryptoProvider.encrypt(rawRows, { fields: ['name'] })

		const mockFetch = vi.fn().mockResolvedValue(encryptedRows)
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				kid: 'test-kid',
				fields: ['name']
			}
		})

		// Set active filter BEFORE API data arrives
		provider.filter = {
			active: true,
			operator: '==' as any,
			field: { category: 'books' }
		}

		await provider.setAPIUrl('/api/filtered-items')

		// Filter should be applied immediately on ingestion
		expect(provider.rowCount).toBe(2)
		expect(provider.pageData.length).toBe(2)
		expect(provider.pageData[0].name).toBe('Alice In Wonderland')
		expect(provider.pageData[1].name).toBe('Charlie and Chocolate Factory')
	})

	it('validates native encryption across ALL 8 ADataProvider variants', async () => {
		// 1. CFlatClientDataProvider (in-memory flat: Datatable, Combobox, Charts)
		const flatClient = new CFlatClientDataProvider({
			pageSize: 5,
			encryption: { enabled: true, key: secretKey, fields: ['metric'] }
		})
		await flatClient.setData([{ id: 1, label: 'Sales', metric: '$50,000' }])
		expect((flatClient.allData[0] as any).metric.__encrypted).toBe(true)
		expect((flatClient.pageData[0] as any).metric).toBe('$50,000')

		// 2. CTreeClientDataProvider (in-memory tree: Trees, Gantt, TreePickers)
		const treeClient = new CTreeClientDataProvider({
			parentKey: 'parentId',
			pageSize: 5,
			encryption: { enabled: true, key: secretKey, fields: ['cost'] }
		})
		await treeClient.setData([
			{ id: 1, parentId: null, task: 'Phase 1', cost: '$10,000' },
			{ id: 2, parentId: 1, task: 'Subtask 1.1', cost: '$4,000' }
		])
		expect((treeClient.allData[0] as any).cost.__encrypted).toBe(true)
		expect((treeClient.pageData[0] as any).cost).toBe('$10,000')
		expect(treeClient.getChildren(1).length).toBe(1)

		// 3. CFlatServerDataProvider (custom handler server flat)
		const encryptedFlatRow = await cryptoProvider.encrypt([{ id: 10, name: 'Server Report', revenue: 99999 }], { fields: ['revenue'] })
		const serverFlat = new CFlatServerDataProvider({
			encryption: { enabled: true, key: secretKey, fields: ['revenue'] }
		})
		serverFlat.setPageDataHandler(() => ({
			rows: encryptedFlatRow,
			rowCount: 1
		}))
		await serverFlat.loadPageData()
		expect((serverFlat.pageData[0] as any).revenue).toBe(99999)

		// 4. CTreeServerDataProvider (custom handler server tree/gantt)
		const encryptedTreeRow = await cryptoProvider.encrypt([{ id: 20, parentId: null, label: 'Gantt Root', budget: 150000 }], { fields: ['budget'] })
		const serverTree = new CTreeServerDataProvider({
			encryption: { enabled: true, key: secretKey, fields: ['budget'] }
		})
		serverTree.setPageDataHandler(() => ({
			rows: encryptedTreeRow,
			rowCount: 1
		}))
		await serverTree.loadPageData()
		expect((serverTree.pageData[0] as any).budget).toBe(150000)

		// 5. CAPIFlatClientDataProvider (API client flat)
		const apiFlatClient = new CAPIFlatClientDataProvider({
			encryption: { enabled: true, key: secretKey, kid: 'test-kid', fields: ['val'] }
		})
		expect(apiFlatClient.isEncryptionEnabled).toBe(true)
		expect(apiFlatClient.requestProvider.encryption?.enabled).toBe(true)

		// 6. CAPITreeClientDataProvider (API client tree/gantt)
		const apiTreeClient = new CAPITreeClientDataProvider({
			encryption: { enabled: true, key: secretKey, kid: 'test-kid', fields: ['val'] }
		})
		expect(apiTreeClient.isEncryptionEnabled).toBe(true)
		expect(apiTreeClient.requestProvider.encryption?.enabled).toBe(true)

		// 7. CAPIFlatServerDataProvider (API server flat)
		const apiFlatServer = new CAPIFlatServerDataProvider({
			encryption: { enabled: true, key: secretKey, kid: 'test-kid', fields: ['val'] }
		})
		expect(apiFlatServer.encryption?.enabled).toBe(true)
		expect(apiFlatServer.requestProvider.encryption?.enabled).toBe(true)

		// 8. CAPITreeServerDataProvider (API server tree/gantt)
		const apiTreeServer = new CAPITreeServerDataProvider({
			encryption: { enabled: true, key: secretKey, kid: 'test-kid', fields: ['val'] }
		})
		expect(apiTreeServer.encryption?.enabled).toBe(true)
		expect(apiTreeServer.requestProvider.encryption?.enabled).toBe(true)
	}, 15000)

	for (const strategy of [ECacheStrategy.Memory, ECacheStrategy.LocalStorage]) {
		it(`CAPIFlatClientDataProvider renders rows on initial load and cached hits with fields: ['ssn'] using ${strategy} cache (BUG-020)`, async () => {
			const mockStorage = new MockStorage()
			vi.stubGlobal('window', { localStorage: mockStorage })
			vi.stubGlobal('localStorage', mockStorage)
			;(CMemoryCache as any).storage?.clear()

			const innerSsnEnvelope1 = await cryptoProvider.encrypt('111-22-3333', {
				aad: 'aad:|record:1|field:ssn'
			})
			const innerSsnEnvelope2 = await cryptoProvider.encrypt('444-55-6666', {
				aad: 'aad:|record:2|field:ssn'
			})
			const rawRows = [
				{ id: 1, name: 'Alice Smith', ssn: innerSsnEnvelope1 },
				{ id: 2, name: 'Bob Jones', ssn: innerSsnEnvelope2 }
			]

			const mockFetch = vi.fn().mockResolvedValue(rawRows)
			;(globalThis as any).$fetch = mockFetch

			const provider = new CAPIFlatClientDataProvider({
				idKey: 'id',
				pageSize: 10,
				cacheStrategy: strategy,
				cacheLifetime: 60_000,
				encryption: {
					enabled: true,
					key: secretKey,
					kid: 'test-kid',
					fields: ['ssn']
				}
			})

			// 1. Initial load from API
			await provider.setAPIUrl('/api/v1/patients')

			expect(mockFetch).toHaveBeenCalledTimes(1)
			expect(provider.rowCount).toBe(2)
			expect(provider.allData).toHaveLength(2)
			expect(provider.pageData).toHaveLength(2)
			expect((provider.pageData[0] as any).name).toBe('Alice Smith')
			expect((provider.pageData[0] as any).ssn).toBe('111-22-3333')
			expect((provider.pageData[1] as any).name).toBe('Bob Jones')
			expect((provider.pageData[1] as any).ssn).toBe('444-55-6666')

			// 2. Subsequent load from cache (e.g. simulated re-mount or navigation back)
			mockFetch.mockRejectedValue(new Error('Network offline — must read from cache'))

			const reloadedProvider = new CAPIFlatClientDataProvider({
				idKey: 'id',
				pageSize: 10,
				cacheStrategy: strategy,
				cacheLifetime: 60_000,
				encryption: {
					enabled: true,
					key: secretKey,
					kid: 'test-kid',
					fields: ['ssn']
				}
			})

			await reloadedProvider.setAPIUrl('/api/v1/patients')

			expect(mockFetch).toHaveBeenCalledTimes(1) // No second fetch triggered
			expect(reloadedProvider.rowCount).toBe(2)
			expect(reloadedProvider.allData).toHaveLength(2)
			expect(reloadedProvider.pageData).toHaveLength(2)
			expect((reloadedProvider.pageData[0] as any).name).toBe('Alice Smith')
			expect((reloadedProvider.pageData[0] as any).ssn).toBe('111-22-3333')
			expect((reloadedProvider.pageData[1] as any).name).toBe('Bob Jones')
			expect((reloadedProvider.pageData[1] as any).ssn).toBe('444-55-6666')

			// 3. In-place refreshData on existing provider instance from cache
			await provider.refreshData()
			expect(provider.rowCount).toBe(2)
			expect(provider.pageData).toHaveLength(2)
			expect((provider.pageData[0] as any).name).toBe('Alice Smith')
			expect((provider.pageData[0] as any).ssn).toBe('111-22-3333')

			vi.unstubAllGlobals()
		}, 15000)
	}
})


