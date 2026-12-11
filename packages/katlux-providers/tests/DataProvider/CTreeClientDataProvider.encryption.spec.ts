import { describe, it, expect } from 'vitest'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { EDataFilterOperator } from '#providers/types'

describe('CTreeClientDataProvider Encryption Suite (DEBT-005)', () => {
	const secretKey = 'tree-client-provider-secret-key32!'
	const cryptoProvider = new CWebCryptoEncryptionProvider(secretKey)

	it('eagerly encrypts designated tree fields while keeping id and parentId in plaintext', async () => {
		const treeItems = [
			{ id: 1, parentId: null, name: 'Root Folder', secretTag: 'CONFIDENTIAL-ROOT' },
			{ id: 2, parentId: 1, name: 'Documents', secretTag: 'CONFIDENTIAL-DOCS' },
			{ id: 3, parentId: 2, name: 'Passports.pdf', secretTag: 'RESTRICTED-PII' }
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

		// 1. Structural keys MUST stay plaintext
		expect((provider.allData[0] as any).id).toBe(1)
		expect((provider.allData[0] as any).parentId).toBeNull()
		expect((provider.allData[1] as any).id).toBe(2)
		expect((provider.allData[1] as any).parentId).toBe(1)

		// 2. allData MUST retain ciphertext for encrypted fields
		expect((provider.allData[0] as any).secretTag.__encrypted).toBe(true)
		expect((provider.allData[1] as any).secretTag.__encrypted).toBe(true)
		expect((provider.allData[2] as any).secretTag.__encrypted).toBe(true)

		// 3. pageData MUST be decrypted
		expect(provider.pageData.length).toBe(3)
		expect((provider.pageData[0] as any).secretTag).toBe('CONFIDENTIAL-ROOT')
		expect((provider.pageData[1] as any).secretTag).toBe('CONFIDENTIAL-DOCS')
		expect((provider.pageData[2] as any).secretTag).toBe('RESTRICTED-PII')

		// 4. Tree hierarchy is intact
		const rootNode = provider.getNode(1)
		expect(rootNode).toBeDefined()
		expect(rootNode?.hasChildren).toBe(true)
		const children = provider.getChildren(1)
		expect(children.length).toBe(1)
		expect(children[0].id).toBe(2)
	})

	it('preserves pre-encrypted tree node envelopes without double-encrypting', async () => {
		const rawTree = [
			{ id: 'dept-1', parentId: null, label: 'Pre-Encrypted Dept' }
		]
		const preEncrypted = await cryptoProvider.encrypt(rawTree, { fields: ['label'] })
		const originalCipher = preEncrypted[0].label.ciphertext

		const provider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['label']
			}
		})

		await provider.setData(preEncrypted)

		expect((provider.allData[0] as any).label.ciphertext).toBe(originalCipher)
		expect((provider.pageData[0] as any).label).toBe('Pre-Encrypted Dept')
	})

	it('supports expansion toggling and pagination while keeping allData ciphertext', async () => {
		const tree = [
			{ id: 1, parentId: null, title: 'Department A' },
			{ id: 2, parentId: 1, title: 'Team Alpha' },
			{ id: 3, parentId: null, title: 'Department B' }
		]

		const provider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false,
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['title']
			}
		})

		await provider.setData(tree)

		// Initially collapsed: visible roots are Department A and Department B
		expect(provider.pageData.length).toBe(2)
		expect((provider.pageData[0] as any).title).toBe('Department A')
		expect((provider.pageData[1] as any).title).toBe('Department B')

		// Expand Department A
		provider.toggleNode(1)
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(3)
		expect((provider.pageData[1] as any).title).toBe('Team Alpha')

		// allData still retains ciphertext
		expect((provider.allData[0] as any).title.__encrypted).toBe(true)
		expect((provider.allData[1] as any).title.__encrypted).toBe(true)
	})

	it('supports runtime key rotation via setEncryption() on tree provider', async () => {
		const oldKey = 'tree-old-key-32-characters-v1!!'
		const newKey = 'tree-new-key-32-characters-v2!!'

		const provider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			encryption: {
				enabled: true,
				key: oldKey,
				fields: ['name']
			}
		})

		await provider.setData([{ id: 10, parentId: null, name: 'V1 Node' }])
		expect((provider.pageData[0] as any).name).toBe('V1 Node')

		provider.setEncryption({
			enabled: true,
			key: newKey,
			fields: ['name']
		})

		await provider.setData([{ id: 20, parentId: null, name: 'V2 Node' }])
		expect((provider.pageData[0] as any).name).toBe('V2 Node')

		const newCrypto = new CWebCryptoEncryptionProvider(newKey)
		const decrypted = await newCrypto.decrypt(provider.allData[0], { fields: ['name'] })
		expect(decrypted.name).toBe('V2 Node')
	})

	it('supports chunked tree ingestion via setDataChunked()', async () => {
		const nodes = Array.from({ length: 30 }, (_, i) => ({
			id: i + 1,
			parentId: i === 0 ? null : Math.floor(i / 2),
			secretPayload: `Tree node secret #${i + 1}`
		}))

		const provider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: true,
			pageSize: 15,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['secretPayload']
			}
		})

		const progressReports: number[] = []
		await provider.setDataChunked(nodes, {
			chunkSize: 10,
			onProgress: (p) => progressReports.push(p.percent),
			yieldStrategy: 'microtask'
		})

		expect(provider.allData.length).toBe(30)
		expect((provider.allData[0] as any).secretPayload.__encrypted).toBe(true)
		expect((provider.pageData[0] as any).secretPayload).toBe('Tree node secret #1')
		expect(progressReports).toContain(100)
	})

	it('supports blind indexing and substring search on encrypted tree nodes with auto-expansion', async () => {
		const treeData = [
			{ id: 1, parentId: null, label: 'Executive Board' },
			{ id: 2, parentId: 1, label: 'Vice Presidents' },
			{ id: 3, parentId: 2, label: 'Chief Security Officer' },
			{ id: 4, parentId: null, label: 'Operations' }
		]

		const provider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false,
			encryption: {
				enabled: true,
				key: secretKey,
				hmacKey: 'dedicated-test-hmac-key',
				fields: ['label'],
				trigramFields: ['label'],
				searchIndex: true
			}
		})

		await provider.setData(treeData)

		// Substring search on encrypted node label 'Security'
		provider.setFilter({
			operator: EDataFilterOperator.In,
			field: { label: 'Security' },
			active: true
		}, true)
		await provider.loadPageData()

		// Matching child (3) causes ancestors (1, 2) to be included and expanded
		const visibleIds = provider.pageData.map((n: any) => n.id)
		expect(visibleIds).toContain(1)
		expect(visibleIds).toContain(2)
		expect(visibleIds).toContain(3)
		expect(visibleIds).not.toContain(4)
	})

	it('auto-expands newly added parent nodes on second setData() when expandedByDefault is true (BUG-6)', async () => {
		const provider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: true,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['label']
			}
		})

		// Initial dataset
		await provider.setData([
			{ id: 1, parentId: null, label: 'Root A' },
			{ id: 2, parentId: 1, label: 'Child A1' }
		])
		expect(provider.expandedNodes.has(1)).toBe(true)

		// Refreshed dataset with new parent node 10
		await provider.setData([
			{ id: 1, parentId: null, label: 'Root A' },
			{ id: 2, parentId: 1, label: 'Child A1' },
			{ id: 10, parentId: null, label: 'Root B' },
			{ id: 11, parentId: 10, label: 'Child B1' }
		])

		// Both parent 1 and newly added parent 10 should be auto-expanded
		expect(provider.expandedNodes.has(1)).toBe(true)
		expect(provider.expandedNodes.has(10)).toBe(true)
	})

	it('runs synchronously with zero crypto overhead when encryption is disabled', () => {
		const provider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId'
		})

		const data = [{ id: 1, parentId: null, name: 'Fast Node' }]
		const ret = provider.setData(data)
		expect(ret).toBeUndefined()
		expect(provider.allData.length).toBe(1)
		expect(provider.pageData[0].name).toBe('Fast Node')
	})

	it('batches updates during loadPageData preventing ciphertext from ever appearing in pageData notifications (BUG-2)', async () => {
		const provider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: secretKey,
				fields: ['secretTag']
			}
		})

		await provider.setData([
			{ id: 1, parentId: null, secretTag: 'Tag 1' },
			{ id: 2, parentId: 1, secretTag: 'Tag 2' }
		])

		const seenTags: any[] = []
		provider.subscribe(() => {
			if (provider.pageData.length > 0) {
				seenTags.push((provider.pageData[0] as any).secretTag)
			}
		})

		await provider.loadPageData()

		expect(seenTags.length).toBeGreaterThan(0)
		for (const tag of seenTags) {
			expect(typeof tag).toBe('string')
			expect(tag).toBe('Tag 1')
			expect((tag as any)?.__encrypted).toBeUndefined()
		}
	})

	describe('BUG-058 Tree Sorting on Encrypted Field', () => {
		it('sorts tree nodes on encrypted field when decryptedCache: true is enabled in CTreeClientDataProvider', async () => {
			const treeData = [
				{ id: 1, parentId: null, title: 'Root Zeta' },
				{ id: 2, parentId: 1, title: 'Child Beta' },
				{ id: 3, parentId: 1, title: 'Child Alpha' },
				{ id: 4, parentId: null, title: 'Root Alpha' },
				{ id: 5, parentId: 4, title: 'Child Omega' },
				{ id: 6, parentId: 4, title: 'Child Delta' }
			]

			const treeProvider = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true,
				encryption: {
					enabled: true,
					key: secretKey,
					fields: ['title'],
					decryptedCache: true
				}
			})

			const warnSpy = vi.spyOn(console, 'warn')

			await treeProvider.setData(treeData)
			expect(treeProvider.allData.length).toBe(6)
			expect((treeProvider.allData[0] as any).title.__encrypted).toBe(true)

			// Sort ascending on encrypted field 'title'
			await treeProvider.setSortList([{ field: 'title', direction: 'asc' }], true)

			// Expected hierarchical order with expandedByDefault:
			// Root Alpha (4)
			//   Child Delta (6)
			//   Child Omega (5)
			// Root Zeta (1)
			//   Child Alpha (3)
			//   Child Beta (2)
			const titlesAsc = treeProvider.pageData.map((node: any) => node.title)
			expect(titlesAsc).toEqual([
				'Root Alpha',
				'Child Delta',
				'Child Omega',
				'Root Zeta',
				'Child Alpha',
				'Child Beta'
			])

			// Sort descending on encrypted field 'title'
			await treeProvider.setSortList([{ field: 'title', direction: 'desc' }], true)

			const titlesDesc = treeProvider.pageData.map((node: any) => node.title)
			expect(titlesDesc).toEqual([
				'Root Zeta',
				'Child Beta',
				'Child Alpha',
				'Root Alpha',
				'Child Omega',
				'Child Delta'
			])

			// Verify direct sorting warning was not logged
			const directSortWarnings = warnSpy.mock.calls.filter(call =>
				String(call[0]).includes('Direct sorting on encrypted column')
			)
			expect(directSortWarnings.length).toBe(0)

			warnSpy.mockRestore()
		})
	})
})
