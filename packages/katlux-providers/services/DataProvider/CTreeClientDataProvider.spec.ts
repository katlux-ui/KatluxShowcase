import { describe, it, expect, vi } from 'vitest'
import { CTreeClientDataProvider } from './CTreeClientDataProvider'
import { CWebCryptoEncryptionProvider } from '../EncryptionProvider/CWebCryptoEncryptionProvider'
import { EDataFilterOperator } from '../types'

describe('CTreeClientDataProvider - BUG-042 Tree Filtering & Sorting on Encrypted Envelopes', () => {
	const secretKey = 'tree-client-provider-secret-key32!'
	const cryptoProvider = new CWebCryptoEncryptionProvider(secretKey)

	it('emits a development warning and guards against [object Object] comparisons when sorting tree nodes on encrypted attributes', async () => {
		const treeItems = [
			{ id: 1, parentId: null, name: 'Root', secretTag: 'ZZZ' },
			{ id: 2, parentId: 1, name: 'Child A', secretTag: 'AAA' },
			{ id: 3, parentId: 1, name: 'Child B', secretTag: 'MMM' }
		]

		const provider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10,
			expandedByDefault: true,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['secretTag']
			}
		})

		await provider.setData(treeItems)

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		// Sort by the encrypted field
		provider.setSortList([{ field: 'secretTag', direction: 'asc' }], true)
		await provider.loadPageData()

		// 1. Explicit sort guard must warn developer about missing TASK-031 shadow buckets
		expect(warnSpy).toHaveBeenCalledWith(
			expect.stringContaining(
				'Sorting on encrypted field "secretTag" is not supported without deterministic sortable shadow buckets (TASK-031)'
			)
		)

		// 2. allData records must remain encrypted at rest
		expect((provider.allData[0] as any).secretTag.__encrypted).toBe(true)

		warnSpy.mockRestore()
	})

	it('emits an informative warning when filtering tree nodes on encrypted field without blind index or decrypted cache, and never matches [object Object]', async () => {
		const treeItems = [
			{ id: 1, parentId: null, name: 'Root Folder', secretNote: 'Top Secret' },
			{ id: 2, parentId: 1, name: 'Child Folder', secretNote: 'Classified' }
		]

		const provider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10,
			expandedByDefault: true,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['secretNote']
				// searchIndex: false, decryptedCache: false
			}
		})

		await provider.setData(treeItems)

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		provider.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { secretNote: 'Top Secret' },
			active: true
		}, true)
		await provider.loadPageData()

		expect(warnSpy).toHaveBeenCalledWith(
			expect.stringContaining(
				'Filtering on encrypted field "secretNote" without a searchIndex or decryptedCache is not supported'
			)
		)
		expect(provider.pageData?.length).toBe(0)

		// Filtering for "[object Object]" must NEVER match raw ciphertext envelope objects
		provider.setFilter({
			operator: EDataFilterOperator.In,
			field: { secretNote: '[object Object]' },
			active: true
		}, true)
		await provider.loadPageData()

		expect(provider.pageData?.length).toBe(0)

		warnSpy.mockRestore()
	})

	it('evaluates tree node filters against decrypted cache when decryptedCache is enabled, preserving hierarchy', async () => {
		const treeItems = [
			{ id: 1, parentId: null, name: 'Company', secretTag: 'ORGANIZATION-ROOT' },
			{ id: 2, parentId: 1, name: 'Finance', secretTag: 'CONFIDENTIAL-FINANCE' },
			{ id: 3, parentId: 2, name: 'Q4_Payroll.pdf', secretTag: 'RESTRICTED-PAYROLL' }
		]

		const provider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10,
			expandedByDefault: true,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['secretTag'],
				decryptedCache: true
			}
		})

		await provider.setData(treeItems)

		// 1. In-memory data at rest MUST retain ciphertext for encrypted fields
		expect((provider.allData[0] as any).secretTag.__encrypted).toBe(true)

		// 2. Filter matching the leaf node via encrypted field 'secretTag'
		provider.setFilter({
			operator: EDataFilterOperator.In,
			field: { secretTag: 'PAYROLL' },
			active: true
		}, true)
		await provider.loadPageData()

		// Leaf node and all ancestor nodes (1, 2) must be visible in pageData
		expect(provider.pageData?.length).toBe(3)
		const ids = provider.pageData?.map((node: any) => node.id)
		expect(ids).toContain(1)
		expect(ids).toContain(2)
		expect(ids).toContain(3)

		// Matched leaf node must have decrypted payload
		const leaf = provider.pageData?.find((n: any) => n.id === 3)
		expect((leaf as any).secretTag).toBe('RESTRICTED-PAYROLL')
	})

	describe('DEBT-025: public cache invalidation and setExpandedNodes methods', () => {
		it('allows setting expanded nodes through setExpandedNodes and invalidates cache', async () => {
			const treeItems = [
				{ id: 1, parentId: null, name: 'Root' },
				{ id: 2, parentId: 1, name: 'Child A' },
				{ id: 3, parentId: 2, name: 'Grandchild' }
			]

			const provider = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: false
			})

			await provider.setData(treeItems)
			expect(provider.pageData.length).toBe(1) // only root

			provider.setExpandedNodes(new Set([1]))
			expect(provider.pageData.length).toBe(2) // root and Child A

			provider.setExpandedNodes([1, 2])
			expect(provider.pageData.length).toBe(3) // all visible

			expect(() => provider.clearVisibleCache()).not.toThrow()
		})
	})
})
