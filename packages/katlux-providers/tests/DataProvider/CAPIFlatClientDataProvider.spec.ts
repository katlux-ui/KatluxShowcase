import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CAPIFlatClientDataProvider } from '#providers/DataProvider/CAPIFlatClientDataProvider'
import { CAPITreeClientDataProvider } from '#providers/DataProvider/CAPITreeClientDataProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { EDataFilterOperator } from '#providers/types'

describe('BUG-037: Optimistic Mutations Encrypted Cache Invariants & Blind Index Search', () => {
	const secretKey = '01234567890123456789012345678901' // 32 bytes
	const hmacKey = 'hmac-key-for-blind-index-32bytes!'
	let cryptoProvider: CWebCryptoEncryptionProvider

	beforeEach(() => {
		vi.restoreAllMocks()
		cryptoProvider = new CWebCryptoEncryptionProvider(secretKey)
		delete (globalThis as any).$fetch
	})

	it('preserves encrypted _allData invariant and immediately indexes row on provider.create()', async () => {
		const row1 = { id: 101, name: 'Alice', secretNotes: 'CONFIDENTIAL-NOTE-101', ssn: '111-11-1111' }
		const row2 = { id: 102, name: 'Bob', secretNotes: 'CONFIDENTIAL-NOTE-102', ssn: '222-22-2222' }

		// Encrypt initial rows at field level
		const encRows = await cryptoProvider.encrypt([row1, row2], { fields: ['secretNotes', 'ssn'] })

		const initialResponse = {
			rows: encRows,
			rowCount: 2
		}

		let capturedMethod: string | null = null

		const mockFetch = vi.fn().mockImplementation((url: string, opts: any) => {
			capturedMethod = opts?.method || 'GET'
			if (capturedMethod === 'POST') {
				// Server creates the record and echoes back the created item
				const createdItem = opts?.body
				return Promise.resolve({ item: createdItem })
			}
			return Promise.resolve(initialResponse)
		})
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			apiUrl: '/api/patients',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				hmacKey,
				searchIndex: true,
				strict: true,
				fields: ['secretNotes', 'ssn'],
				blindIndexFields: ['secretNotes'],
				trigramFields: ['secretNotes']
			}
		})

		// Initial load
		await provider.refreshData()
		expect(provider.rowCount).toBe(2)
		expect(provider.allData.length).toBe(2)
		// Initial rows in allData must be encrypted
		expect((provider.allData[0].secretNotes as { __encrypted?: boolean }).__encrypted).toBe(true)
		expect((provider.allData[1].secretNotes as { __encrypted?: boolean }).__encrypted).toBe(true)

		// 1. Create a new item with plaintext fields
		const newPatient = {
			id: 103,
			name: 'Charlie',
			secretNotes: 'CONFIDENTIAL-NOTE-103',
			ssn: '333-33-3333'
		}

		await provider.create(newPatient)

		// Assert (1): allData must strictly preserve the encrypted cache-at-rest invariant
		expect(provider.allData.length).toBe(3)
		const createdStoredRow = provider.allData.find(r => r.id === 103)
		expect(createdStoredRow).toBeDefined()
		expect(createdStoredRow!.name).toBe('Charlie') // identity field
		// Encrypted fields in allData MUST be ciphertext envelopes, NOT raw plaintext
		expect((createdStoredRow!.secretNotes as { __encrypted?: boolean }).__encrypted).toBe(true)
		expect((createdStoredRow!.ssn as { __encrypted?: boolean }).__encrypted).toBe(true)
		expect(createdStoredRow!.secretNotes).not.toBe('CONFIDENTIAL-NOTE-103')
		expect(createdStoredRow!.ssn).not.toBe('333-33-3333')

		// PageData must be decrypted
		const createdPageRow = provider.pageData.find(r => r.id === 103)
		expect(createdPageRow).toBeDefined()
		expect(createdPageRow!.secretNotes).toBe('CONFIDENTIAL-NOTE-103')
		expect(createdPageRow!.ssn).toBe('333-33-3333')

		// Assert (2): Immediately filtering for the newly created item finds the record via blind index
		provider.setFilter({
			field: { secretNotes: 'CONFIDENTIAL-NOTE-103' },
			operator: EDataFilterOperator.Equal,
			active: true
		}, true)
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(1)
		expect(provider.pageData[0].id).toBe(103)
		expect(provider.pageData[0].name).toBe('Charlie')
		expect(provider.pageData[0].secretNotes).toBe('CONFIDENTIAL-NOTE-103')

		// Also test trigram / substring search on newly created record
		provider.setFilter({
			field: { secretNotes: 'NOTE-103' },
			operator: 'contains' as any,
			active: true
		}, true)
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(1)
		expect(provider.pageData[0].id).toBe(103)

		// Search for non-matching query returns 0
		provider.setFilter({
			field: { secretNotes: 'NON-EXISTENT-NOTE' },
			operator: EDataFilterOperator.Equal,
			active: true
		}, true)
		await provider.loadPageData()
		expect(provider.pageData.length).toBe(0)
	})

	it('preserves encrypted _allData invariant and updates search index on provider.update()', async () => {
		const row1 = { id: 201, name: 'David', diagnosis: 'DIAG-CARDIAC-201' }
		const encRows = await cryptoProvider.encrypt([row1], { fields: ['diagnosis'] })

		const initialResponse = {
			rows: encRows,
			rowCount: 1
		}

		const mockFetch = vi.fn().mockImplementation((url: string, opts: any) => {
			if (opts?.method === 'PUT') {
				return Promise.resolve({ item: opts?.body })
			}
			return Promise.resolve(initialResponse)
		})
		;(globalThis as any).$fetch = mockFetch

		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			apiUrl: '/api/records',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				hmacKey,
				searchIndex: true,
				strict: true,
				fields: ['diagnosis'],
				blindIndexFields: ['diagnosis']
			}
		})

		await provider.refreshData()
		expect(provider.pageData[0].diagnosis).toBe('DIAG-CARDIAC-201')
		expect((provider.allData[0].diagnosis as { __encrypted?: boolean }).__encrypted).toBe(true)

		// Update the record with a new plaintext diagnosis
		await provider.update({
			id: 201,
			diagnosis: 'DIAG-RESOLVED-SUPER-HEALTHY'
		})

		// 1. allData preserves encrypted invariant
		expect((provider.allData[0].diagnosis as { __encrypted?: boolean }).__encrypted).toBe(true)
		expect(provider.allData[0].diagnosis).not.toBe('DIAG-RESOLVED-SUPER-HEALTHY')

		// 2. pageData reflects the updated decrypted value
		expect(provider.pageData[0].diagnosis).toBe('DIAG-RESOLVED-SUPER-HEALTHY')

		// 3. Search index is updated: filtering for the old value returns 0
		provider.setFilter({
			field: { diagnosis: 'DIAG-CARDIAC-201' },
			operator: EDataFilterOperator.Equal,
			active: true
		}, true)
		await provider.loadPageData()
		expect(provider.pageData.length).toBe(0)

		// 4. Filtering for the new updated value returns 1
		provider.setFilter({
			field: { diagnosis: 'DIAG-RESOLVED-SUPER-HEALTHY' },
			operator: EDataFilterOperator.Equal,
			active: true
		}, true)
		await provider.loadPageData()
		expect(provider.pageData.length).toBe(1)
		expect(provider.pageData[0].id).toBe(201)
		expect(provider.pageData[0].diagnosis).toBe('DIAG-RESOLVED-SUPER-HEALTHY')
	})

	it('preserves encrypted _allData invariant and updates search index on CAPITreeClientDataProvider mutations', async () => {
		const rootNode = { id: 301, name: 'Root Folder', classifiedNote: 'SECRET-ROOT-NOTE', parentId: null }
		const encRoot = await cryptoProvider.encrypt([rootNode], { fields: ['classifiedNote'] })

		const mockFetch = vi.fn().mockImplementation((url: string, opts: any) => {
			if (opts?.method === 'POST') {
				return Promise.resolve({ item: opts?.body })
			}
			return Promise.resolve({ rows: encRoot, rowCount: 1 })
		})
		;(globalThis as any).$fetch = mockFetch

		const treeProvider = new CAPITreeClientDataProvider({
			idKey: 'id',
			apiUrl: '/api/trees',
			encryption: {
				enabled: true,
				key: secretKey,
				hmacKey,
				searchIndex: true,
				strict: true,
				fields: ['classifiedNote'],
				blindIndexFields: ['classifiedNote']
			}
		})

		await treeProvider.refreshData()
		expect((treeProvider.allData[0].classifiedNote as { __encrypted?: boolean }).__encrypted).toBe(true)
		expect(treeProvider.pageData[0].classifiedNote).toBe('SECRET-ROOT-NOTE')

		// Create child node
		await treeProvider.create({
			id: 302,
			name: 'Child Node',
			classifiedNote: 'CHILD-SECRET-NOTE-302',
			parentId: 301
		})

		expect(treeProvider.allData.length).toBe(2)
		const childInAllData = treeProvider.allData.find(r => r.id === 302)
		expect(childInAllData).toBeDefined()
		expect((childInAllData!.classifiedNote as { __encrypted?: boolean }).__encrypted).toBe(true)

		// Filter for child note via search index
		treeProvider.setFilter({
			field: { classifiedNote: 'CHILD-SECRET-NOTE-302' },
			operator: EDataFilterOperator.Equal,
			active: true
		}, true)
		await treeProvider.loadPageData()

		const visibleIds = treeProvider.pageData.map((n: any) => n.id)
		expect(visibleIds).toContain(301) // Root parent included for tree hierarchy
		expect(visibleIds).toContain(302) // Matching child
		const childNode = treeProvider.pageData.find((n: any) => n.id === 302)
		expect(childNode?.classifiedNote).toBe('CHILD-SECRET-NOTE-302')
	})
})
