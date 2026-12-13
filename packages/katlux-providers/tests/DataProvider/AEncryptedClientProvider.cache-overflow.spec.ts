import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'
import { EDataFilterOperator, type IEncryptionProvider, type IEncryptedPayload } from '#providers/types'

/**
 * Fast deterministic cipher provider emitting canonical `{ __encrypted: true }` field envelopes
 * so >5,000-row overflow tests exercise the exact encryption/decryption pipeline quickly and deterministically.
 */
function createFastEnvelopeCipher(tag: string = 'v1'): IEncryptionProvider {
	const encode = (val: unknown): IEncryptedPayload => ({
		__encrypted: true,
		alg: 'AES-GCM',
		iv: `${tag}-iv`,
		ciphertext: `${tag}:${JSON.stringify(val)}`
	})
	const decode = (payload: any): any => {
		if (!payload || typeof payload !== 'object' || payload.__encrypted !== true) return payload
		const ct = String(payload.ciphertext || '')
		if (!ct.startsWith(`${tag}:`)) {
			throw new Error('Cipher tag mismatch')
		}
		return JSON.parse(ct.slice(tag.length + 1))
	}

	return {
		isEncrypted(payload: any): boolean {
			return Boolean(payload && typeof payload === 'object' && payload.__encrypted === true)
		},
		async encrypt(data: any, options?: { fields?: string[] }): Promise<any> {
			const fields = options?.fields || []
			const encryptOne = (row: any) => {
				if (!row || typeof row !== 'object') return row
				const out: Record<string, any> = { ...row }
				for (const f of fields) {
					if (out[f] !== undefined && !out[f]?.__encrypted) {
						out[f] = encode(out[f])
					}
				}
				return out
			}
			return Array.isArray(data) ? data.map(encryptOne) : encryptOne(data)
		},
		async decrypt(data: any, options?: { fields?: string[] }): Promise<any> {
			const fields = options?.fields || []
			const decryptOne = (row: any) => {
				if (!row || typeof row !== 'object') return row
				const out: Record<string, any> = { ...row }
				for (const f of fields) {
					if (out[f]?.__encrypted === true) {
						out[f] = decode(out[f])
					}
				}
				return out
			}
			return Array.isArray(data) ? data.map(decryptOne) : decryptOne(data)
		}
	}
}

const pad5 = (n: number) => String(n).padStart(5, '0')

describe('AEncryptedClientProvider', () => {
	it('CFlatClientDataProvider accurately filters, sorts, and keeps page navigation stable over 6,000 encrypted rows with default 5,000 cache limit', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		try {
			const totalRows = 6000
			// Insert in reverse order so sorting must reorder across cache eviction boundaries
			const rawRows = Array.from({ length: totalRows }, (_, idx) => {
				const num = totalRows - idx // 6000 down to 1
				const isMatch = num % 2 === 0
				return {
					id: num,
					name: isMatch ? `match-${pad5(num)}` : `other-${pad5(num)}`,
					group: isMatch ? 'even' : 'odd'
				}
			})

			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 20,
				encryption: {
					enabled: true,
					fields: ['name'],
					decryptedCache: true,
					customProvider: createFastEnvelopeCipher()
				}
			})

			await provider.setData(rawRows)
			expect(provider.allData.length).toBe(totalRows)
			expect((provider as any)._decryptedCache.size).toBeLessThanOrEqual(5000)

			// 1. Filter accuracy over 6,000 rows: must return all 3,000 matches (not 2,500)
			provider.setFilter({
				operator: EDataFilterOperator.Contains,
				field: { name: 'match-' },
				active: true
			})
			await provider.loadPageData()

			expect(provider.rowCount).toBe(3000)
			expect(provider.filteredData.length).toBe(3000)
			expect((provider as any)._decryptedCache.size).toBeLessThanOrEqual(5000)
			const skippedWarnings = warnSpy.mock.calls.filter(call =>
				String(call[0]).includes('decrypted cache entry is unavailable')
			)
			expect(skippedWarnings.length).toBe(0)

			// 2. Sort accuracy over filtered 3,000 matches: first row must be match-00002
			provider.setSortList([{ field: 'name', direction: 'asc' }])
			await provider.loadPageData()

			const page1First = provider.pageData.map((r: any) => r.name)
			expect(page1First[0]).toBe('match-00002')
			expect(page1First[1]).toBe('match-00004')
			expect(page1First[19]).toBe('match-00040')

			// 3. Page navigation stability: Page 1 -> Page 2 -> Page 1 must return identical rows
			provider.setCurrentPage(2)
			await provider.loadPageData()
			const page2Names = provider.pageData.map((r: any) => r.name)
			expect(page2Names[0]).toBe('match-00042')
			expect(page2Names[19]).toBe('match-00080')

			provider.setCurrentPage(1)
			await provider.loadPageData()
			expect(provider.pageData.map((r: any) => r.name)).toEqual(page1First)

			// Last page of filtered results ends with match-06000
			provider.setCurrentPage(150)
			await provider.loadPageData()
			expect((provider.pageData[19] as any).name).toBe('match-06000')

			// 4. Full 6,000-row sort (unfiltered, >5,000 rows) must remain exact and bounded
			provider.setFilter(null)
			provider.setCurrentPage(1)
			await provider.loadPageData()

			expect(provider.rowCount).toBe(6000)
			expect((provider.pageData[0] as any).name).toBe('match-00002')
			expect((provider as any)._decryptedCache.size).toBeLessThanOrEqual(5000)

			// Verify boundary between match-06000 (index 2999) and other-00001 (index 3000)
			const boundarySlice = await provider.resolveRangeRows(2999, 3001)
			expect((boundarySlice[0] as any).name).toBe('match-06000')
			expect((boundarySlice[1] as any).name).toBe('other-00001')
			expect((provider as any)._decryptedCache.size).toBeLessThanOrEqual(5000)

			// Verify very last row of all 6,000 sorted rows
			provider.setCurrentPage(300)
			await provider.loadPageData()
			expect((provider.pageData[19] as any).name).toBe('other-05999')
		} finally {
			warnSpy.mockRestore()
		}
	})

	it('CTreeClientDataProvider accurately filters, sorts, and keeps page navigation stable over 6,000 encrypted tree nodes', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		try {
			const totalRows = 6000
			// 6,000 root tree nodes inserted in reverse order so sort crosses cache eviction boundary
			const treeRows = Array.from({ length: totalRows }, (_, idx) => {
				const num = totalRows - idx // 6000 down to 1
				const isMatch = num % 2 === 0
				return {
					id: num,
					parentId: null as number | null,
					name: isMatch ? `match-${pad5(num)}` : `other-${pad5(num)}`
				}
			})

			const provider = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 20,
				expandedByDefault: true,
				encryption: {
					enabled: true,
					fields: ['name'],
					decryptedCache: true,
					customProvider: createFastEnvelopeCipher()
				}
			})

			await provider.setData(treeRows)
			expect((provider as any)._decryptedCache.size).toBeLessThanOrEqual(5000)
			expect((provider as any)._decryptedNodeMap.size).toBeLessThanOrEqual(5000)

			// 1. Filter accuracy over 6,000 tree nodes
			provider.setFilter({
				operator: EDataFilterOperator.Contains,
				field: { name: 'match-' },
				active: true
			})
			await provider.loadPageData()

			expect(provider.rowCount).toBe(3000)
			expect(provider.filteredData.length).toBe(3000)
			const skippedWarnings = warnSpy.mock.calls.filter(call =>
				String(call[0]).includes('decrypted cache entry is unavailable')
			)
			expect(skippedWarnings.length).toBe(0)

			// 2. Sort ascending over encrypted field
			provider.setSortList([{ field: 'name', direction: 'asc' }])
			await provider.loadPageData()

			const page1Snapshot = provider.pageData.map((r: any) => ({ id: r.id, name: r.name }))
			expect(page1Snapshot[0]).toEqual({ id: 2, name: 'match-00002' })
			expect(page1Snapshot[1]).toEqual({ id: 4, name: 'match-00004' })
			expect(page1Snapshot[19]).toEqual({ id: 40, name: 'match-00040' })

			// 3. Page navigation stability: Page 1 -> Page 2 -> Page 1 MUST NOT alter Page 1 contents
			provider.setCurrentPage(2)
			await provider.loadPageData()
			const page2Snapshot = provider.pageData.map((r: any) => ({ id: r.id, name: r.name }))
			expect(page2Snapshot[0]).toEqual({ id: 42, name: 'match-00042' })
			expect(page2Snapshot[19]).toEqual({ id: 80, name: 'match-00080' })

			provider.setCurrentPage(1)
			await provider.loadPageData()
			expect(provider.pageData.map((r: any) => ({ id: r.id, name: r.name }))).toEqual(page1Snapshot)

			// 4. Switching sort direction while filtered preserves all 3,000 matches
			provider.setSortList([{ field: 'name', direction: 'desc' }])
			await provider.loadPageData()
			expect(provider.rowCount).toBe(3000)
			expect((provider.pageData[0] as any).name).toBe('match-06000')
			expect((provider.pageData[19] as any).name).toBe('match-05962')

			// 5. Unfiltered 6,000-node sort + Page 1 -> Page 2 -> Page 1 stability
			provider.setFilter(null)
			provider.setSortList([{ field: 'name', direction: 'asc' }])
			provider.setCurrentPage(1)
			await provider.loadPageData()

			expect(provider.rowCount).toBe(6000)
			const unfilteredPage1 = provider.pageData.map((r: any) => ({ id: r.id, name: r.name }))
			expect(unfilteredPage1[0]).toEqual({ id: 2, name: 'match-00002' })

			provider.setCurrentPage(2)
			await provider.loadPageData()
			expect((provider.pageData[0] as any).name).toBe('match-00042')

			provider.setCurrentPage(1)
			await provider.loadPageData()
			expect(provider.pageData.map((r: any) => ({ id: r.id, name: r.name }))).toEqual(unfilteredPage1)
			expect((provider as any)._decryptedCache.size).toBeLessThanOrEqual(5000)
			expect((provider as any)._decryptedNodeMap.size).toBeLessThanOrEqual(5000)
		} finally {
			warnSpy.mockRestore()
		}
	})

	it('enforces bounded cache invariant with real WebCrypto AES-GCM when dataset exceeds maxDecryptedCacheSize (flat, tree, unpaginated pageSize=0, and cache invalidation)', async () => {
		// Use raw 32-byte key with kdf: 'none' for fast real AES-GCM WebCrypto execution
		const rawKey = new Uint8Array(32)
		for (let i = 0; i < 32; i++) rawKey[i] = i + 1

		const rows = Array.from({ length: 80 }, (_, idx) => {
			const num = 80 - idx
			return {
				id: num,
				parentId: num > 40 ? num - 40 : null,
				name: num % 2 === 0 ? `alpha-${pad5(num)}` : `beta-${pad5(num)}`
			}
		})

		// Flat provider with tiny maxDecryptedCacheSize (20 < 80 rows) and pageSize=0 (all rows on page 1)
		const flat = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 0,
			encryption: {
				enabled: true,
				key: rawKey,
				kdf: 'none',
				fields: ['name'],
				decryptedCache: true,
				maxDecryptedCacheSize: 20
			}
		})

		await flat.setData(rows)
		expect((flat as any)._decryptedCache.size).toBeLessThanOrEqual(20)
		// Even with pageSize=0 (> maxDecryptedCacheSize), every row in pageData must be decrypted
		expect(flat.pageData.length).toBe(80)
		expect(flat.pageData.every((r: any) => typeof r.name === 'string')).toBe(true)

		// Filter + sort over 80 real AES-GCM rows with cache cap 20
		flat.setFilter({
			operator: EDataFilterOperator.Contains,
			field: { name: 'alpha-' },
			active: true
		})
		flat.setSortList([{ field: 'name', direction: 'asc' }])
		await flat.loadPageData()

		expect(flat.rowCount).toBe(40)
		expect((flat.pageData[0] as any).name).toBe('alpha-00002')
		expect((flat.pageData[39] as any).name).toBe('alpha-00080')
		expect((flat as any)._decryptedCache.size).toBeLessThanOrEqual(20)

		// Tree provider with hierarchical parents/children and maxDecryptedCacheSize=20
		const tree = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 0,
			expandedByDefault: true,
			encryption: {
				enabled: true,
				key: rawKey,
				kdf: 'none',
				fields: ['name'],
				decryptedCache: true,
				maxDecryptedCacheSize: 20
			}
		})

		await tree.setData(rows)
		expect((tree as any)._decryptedCache.size).toBeLessThanOrEqual(20)
		expect((tree as any)._decryptedNodeMap.size).toBeLessThanOrEqual(20)
		expect(tree.pageData.length).toBe(80)
		expect(tree.pageData.every((r: any) => typeof r.name === 'string')).toBe(true)

		// Filter tree on child/parent encrypted field + sort + collapse/expand stability
		tree.setFilter({
			operator: EDataFilterOperator.Contains,
			field: { name: 'alpha-' },
			active: true
		})
		tree.setSortList([{ field: 'name', direction: 'asc' }])
		await tree.loadPageData()

		const matchedAlphaCount = tree.pageData.filter((r: any) => String(r.name).startsWith('alpha-')).length
		expect(matchedAlphaCount).toBe(40)
		expect((tree.pageData[0] as any).name).toBe('alpha-00002')

		// Toggle a root node while filtered must not drop evicted matching rows
		tree.toggleNode(2)
		await tree.loadPageData()
		expect(tree.pageData.filter((r: any) => String(r.name).startsWith('alpha-')).length).toBe(40)

		// Cache invalidation & reconfiguration via setEncryption / setData / refresh
		tree.setEncryption({
			enabled: true,
			key: rawKey,
			kdf: 'none',
			fields: ['name'],
			decryptedCache: true,
			maxDecryptedCacheSize: 50
		})
		expect((tree as any)._decryptedCache.maxSize).toBe(50)
		expect((tree as any)._decryptedNodeMap.maxSize).toBe(50)

		// Replace dataset via setData and verify no stale cache / _matchingNodeIdsCache leaks
		await tree.setData([
			{ id: 101, parentId: null, name: 'alpha-99999' },
			{ id: 102, parentId: null, name: 'beta-99999' }
		])
		expect(tree.rowCount).toBe(1)
		expect((tree.pageData[0] as any).name).toBe('alpha-99999')

		await tree.refresh()
		expect(tree.rowCount).toBe(1)
		expect((tree.pageData[0] as any).name).toBe('alpha-99999')
	})

	it('preserves all verified candidates during searchIndex post-verification when candidate count exceeds maxDecryptedCacheSize', async () => {
		const rawKey = new Uint8Array(32)
		const hmacKey = new Uint8Array(32)
		for (let i = 0; i < 32; i++) {
			rawKey[i] = i + 1
			hmacKey[i] = 255 - i
		}

		// 60 matching rows + 20 false-positive trigram rows (contain 'abc' & 'bcd' non-contiguously: 'abc-xyz-bcd')
		const rows = [
			...Array.from({ length: 60 }, (_, i) => ({
				id: i + 1,
				name: `abcd-item-${pad5(i + 1)}`
			})),
			...Array.from({ length: 20 }, (_, i) => ({
				id: 100 + i + 1,
				name: `abc-sep-bcd-${pad5(i + 1)}`
			}))
		]

		const flat = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 100,
			encryption: {
				enabled: true,
				key: rawKey,
				hmacKey,
				kdf: 'none',
				fields: ['name'],
				searchIndex: true,
				decryptedCache: true,
				maxDecryptedCacheSize: 15
			}
		})

		await flat.setData(rows)
		flat.setFilter({
			operator: EDataFilterOperator.Contains,
			field: { name: 'abcd' },
			active: true
		})
		await flat.loadPageData()

		expect(flat.rowCount).toBe(60)
		expect(flat.pageData.length).toBe(60)
		expect(flat.pageData.every((r: any) => String(r.name).includes('abcd'))).toBe(true)
		expect((flat as any)._decryptedCache.size).toBeLessThanOrEqual(15)

		const tree = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 100,
			expandedByDefault: true,
			encryption: {
				enabled: true,
				key: rawKey,
				hmacKey,
				kdf: 'none',
				fields: ['name'],
				searchIndex: true,
				decryptedCache: true,
				maxDecryptedCacheSize: 15
			}
		})

		await tree.setData(rows.map(r => ({ ...r, parentId: null })))
		tree.setFilter({
			operator: EDataFilterOperator.Contains,
			field: { name: 'abcd' },
			active: true
		})
		await tree.loadPageData()

		expect(tree.rowCount).toBe(60)
		expect(tree.pageData.length).toBe(60)
		expect(tree.pageData.every((r: any) => String(r.name).includes('abcd'))).toBe(true)
		expect((tree as any)._decryptedCache.size).toBeLessThanOrEqual(15)
		expect((tree as any)._decryptedNodeMap.size).toBeLessThanOrEqual(15)
	})
})

