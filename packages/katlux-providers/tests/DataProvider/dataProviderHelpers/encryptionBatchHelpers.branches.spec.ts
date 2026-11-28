import { describe, it, expect, vi } from 'vitest'
import {
	prepareIncomingEncryptedRows,
	prepareCreatedMutationRow,
	prepareUpdatedMutationRow,
	resolveEncryptedSortValue,
	verifyEncryptedFilterCandidates,
	type IProviderEncryptionHost
} from '#providers/DataProvider/dataProviderHelpers/encryptionBatchHelpers'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'
import { encryptRows } from '#providers/DataProvider/encryptionHelpers'
import { EDataFilterOperator } from '#providers/types'

function createMockHost(overrides: Partial<IProviderEncryptionHost<any>> = {}): IProviderEncryptionHost<any> {
	const cache = new Map<any, any>()
	return {
		isEncryptionEnabled: true,
		encryption: { enabled: true, decryptedCache: true, fields: ['name'] },
		idKey: 'id',
		searchIndex: {
			indexPreEncryptedRows: vi.fn(),
			getEntry: vi.fn(() => ({ bucket: 42 })),
			verifyDecryptedRow: vi.fn(() => true)
		},
		encryptRows: vi.fn(async (rows: any[]) => rows.map((r: any) => ({ ...r, __encrypted: true }))),
		encryptRowsChunked: vi.fn(async (rows: any[]) => rows.map((r: any) => ({ ...r, __encrypted: true }))),
		indexPreEncryptedRows: vi.fn(async () => { }),
		populateDecryptedCache: vi.fn(async rows => {
			for (const r of rows) cache.set(r, { ...r, name: 'dec' })
		}),
		cacheDecryptedRow: vi.fn((enc, dec) => cache.set(enc, dec)),
		getDecryptedRow: vi.fn(r => cache.get(r)),
		decryptRows: vi.fn(async (rows: any[]) => ({ rows: rows.map((r: any) => ({ ...r, name: 'dec' })), decrypted: true })),
		invalidateDecryptedRow: vi.fn(r => cache.delete(r)),
		...overrides
	}
}

describe('encryptionBatchHelpers branch coverage', () => {
	it('prepareIncomingEncryptedRows skips eager populateDecryptedCache for pre-encrypted rows while preserving search indexing and stale cancellation', async () => {
		const preHost = createMockHost({
			encryption: { enabled: true, preEncrypted: true, decryptedCache: true, fields: ['name'] }
		})
		const nodeMap = new Map<string | number, any>()
		const preRows = [
			{ id: 1, name: { __encrypted: true, data: 'c1' } },
			{ id: 2, name: { __encrypted: true, data: 'c2' } }
		]
		const isStale = () => false

		const res = await prepareIncomingEncryptedRows(preHost, preRows, {
			populateCache: true,
			decryptedNodeMap: nodeMap,
			isStale
		})

		expect(res).toEqual({ rows: preRows, preEncrypted: true, stale: false })
		expect(preHost.indexPreEncryptedRows).toHaveBeenCalledTimes(1)
		expect(preHost.indexPreEncryptedRows).toHaveBeenCalledWith(preRows, { isStale })
		expect(preHost.populateDecryptedCache).not.toHaveBeenCalled()
		expect(preHost.encryptRows).not.toHaveBeenCalled()
		expect(preHost.encryptRowsChunked).not.toHaveBeenCalled()
		expect(nodeMap.size).toBe(0)

		// Auto-detected pre-encrypted rows without searchIndex skip both indexing and eager cache decryption
		const noIndexHost = createMockHost({
			searchIndex: undefined,
			encryption: { enabled: true, decryptedCache: true, fields: ['name'] }
		})
		const autoPreRes = await prepareIncomingEncryptedRows(noIndexHost, preRows, {
			populateCache: true,
			decryptedNodeMap: nodeMap
		})
		expect(autoPreRes).toEqual({ rows: preRows, preEncrypted: true, stale: false })
		expect(noIndexHost.indexPreEncryptedRows).not.toHaveBeenCalled()
		expect(noIndexHost.populateDecryptedCache).not.toHaveBeenCalled()
		expect(nodeMap.size).toBe(0)

		// Stale cancellation during pre-encrypted indexing returns stale: true
		let becameStale = false
		const staleHost = createMockHost({
			encryption: { enabled: true, preEncrypted: true, decryptedCache: true, fields: ['name'] },
			indexPreEncryptedRows: vi.fn(async () => {
				becameStale = true
			})
		})
		const staleRes = await prepareIncomingEncryptedRows(staleHost, preRows, {
			populateCache: true,
			isStale: () => becameStale
		})
		expect(staleRes).toEqual({ rows: preRows, preEncrypted: true, stale: true })
		expect(staleHost.populateDecryptedCache).not.toHaveBeenCalled()
	})

	it('prepareIncomingEncryptedRows encrypts plaintext rows, populates cache/nodeMap, and honors chunked/stale/mixed-batch guards', async () => {
		// Disabled or empty short-circuits
		const disabledHost = createMockHost({ isEncryptionEnabled: false })
		expect(await prepareIncomingEncryptedRows(disabledHost, [{ id: 1, name: 'A' }])).toEqual({
			rows: [{ id: 1, name: 'A' }],
			preEncrypted: false,
			stale: false
		})
		const enabledHost = createMockHost()
		expect(await prepareIncomingEncryptedRows(enabledHost, [])).toEqual({
			rows: [],
			preEncrypted: false,
			stale: false
		})

		// Plaintext ingestion encrypts and populates decryptedCache + decryptedNodeMap
		const nodeMap = new Map<string | number, any>()
		const plainRows = [
			{ id: 1, name: 'Alice' },
			{ id: 2, name: 'Bob' }
		]
		const plainRes = await prepareIncomingEncryptedRows(enabledHost, plainRows, {
			populateCache: true,
			decryptedNodeMap: nodeMap
		})
		expect(plainRes.preEncrypted).toBe(false)
		expect(plainRes.stale).toBe(false)
		expect(enabledHost.encryptRows).toHaveBeenCalledWith(plainRows)
		expect(enabledHost.cacheDecryptedRow).toHaveBeenCalledTimes(2)
		expect(nodeMap.get(1)).toEqual({ id: 1, name: 'Alice' })
		expect(nodeMap.get(2)).toEqual({ id: 2, name: 'Bob' })

		// Mixed batch (first row encrypted, later row plaintext configured field) falls back to encrypting
		// and does not cache the already-encrypted row as plaintext
		const mixedHost = createMockHost({
			encryption: { enabled: true, decryptedCache: true, fields: ['name'] }
		})
		const mixedNodeMap = new Map<string | number, any>()
		const mixedRows = [
			{ id: 10, name: { __encrypted: true, data: 'cipher' } },
			{ id: 11, name: 'Plain' }
		]
		const mixedRes = await prepareIncomingEncryptedRows(mixedHost, mixedRows, {
			populateCache: true,
			decryptedNodeMap: mixedNodeMap
		})
		expect(mixedRes.preEncrypted).toBe(false)
		expect(mixedHost.encryptRows).toHaveBeenCalledWith(mixedRows)
		expect(mixedHost.cacheDecryptedRow).toHaveBeenCalledTimes(1)
		expect(mixedNodeMap.has(10)).toBe(false)
		expect(mixedNodeMap.get(11)).toEqual({ id: 11, name: 'Plain' })

		// chunkedOptions uses encryptRowsChunked; requireConfiguredFields skips when fields missing
		const chunkHost = createMockHost()
		const chunkedRes = await prepareIncomingEncryptedRows(chunkHost, [{ id: 3, name: 'Carol' }], {
			chunkedOptions: { chunkSize: 1 },
			populateCache: true
		})
		expect(chunkedRes.preEncrypted).toBe(false)
		expect(chunkHost.encryptRowsChunked).toHaveBeenCalledTimes(1)

		const noFieldsHost = createMockHost({ encryption: { enabled: true, fields: [] } })
		const skippedRes = await prepareIncomingEncryptedRows(noFieldsHost, [{ id: 4, name: 'Dave' }], {
			requireConfiguredFields: true
		})
		expect(skippedRes).toEqual({ rows: [{ id: 4, name: 'Dave' }], preEncrypted: false, stale: false })
		expect(noFieldsHost.encryptRows).not.toHaveBeenCalled()

		// Stale cancellation after plaintext encryption skips cache population
		let becameStale = false
		const stalePlainHost = createMockHost({
			encryptRows: vi.fn(async (rows: any[]) => {
				becameStale = true
				return rows.map(r => ({ ...r, __encrypted: true }))
			})
		})
		const stalePlainRes = await prepareIncomingEncryptedRows(stalePlainHost, [{ id: 5, name: 'Eve' }], {
			populateCache: true,
			isStale: () => becameStale
		})
		expect(stalePlainRes.stale).toBe(true)
		expect(stalePlainHost.cacheDecryptedRow).not.toHaveBeenCalled()
	})

	it('CFlatClientDataProvider and CTreeClientDataProvider ingest pre-encrypted datasets lazily and still filter/sort accurately on demand', async () => {
		const key = 'test-secret-key-for-lazy-preencrypted-ingestion-32b'
		const plainFlat = [
			{ id: 1, name: 'Zara' },
			{ id: 2, name: 'Alice' },
			{ id: 3, name: 'Maya' },
			{ id: 4, name: 'Bruno' }
		]
		const preEncryptedFlat = await encryptRows(
			plainFlat,
			{ enabled: true, key, fields: ['name'] },
			undefined,
			'id'
		)

		const flatDp = new CFlatClientDataProvider<any>({
			pageSize: 2,
			encryption: {
				enabled: true,
				key,
				fields: ['name'],
				preEncrypted: true,
				decryptedCache: true
			}
		})
		const flatPopulateSpy = vi.spyOn(flatDp, 'populateDecryptedCache')
		await flatDp.setData(preEncryptedFlat)

		// Ingestion must not eagerly call populateDecryptedCache for the whole batch
		expect(flatPopulateSpy).not.toHaveBeenCalled()
		// First page is decrypted on demand by loadPageData
		expect(flatDp.pageData.map(r => r.name)).toEqual(['Zara', 'Alice'])
		// Off-page rows remain uncached until needed
		expect(flatDp.getDecryptedRow(preEncryptedFlat[2])).toBeUndefined()
		expect(flatDp.getDecryptedRow(preEncryptedFlat[3])).toBeUndefined()

		// Sorting on the encrypted field still works via on-demand decryption
		await flatDp.setSortList([{ field: 'name', direction: 'asc' }], true)
		expect(flatDp.pageData.map(r => r.name)).toEqual(['Alice', 'Bruno'])

		// Filtering on the encrypted field finds off-page matches accurately
		await flatDp.setFilter({ active: true, field: { name: 'Maya' }, operator: EDataFilterOperator.Equal }, true)
		expect(flatDp.pageData.map(r => r.name)).toEqual(['Maya'])

		// Same lazy-ingestion invariant on CTreeClientDataProvider
		const plainTree = [
			{ id: 1, parentId: null, name: 'Root-Z' },
			{ id: 2, parentId: null, name: 'Root-A' },
			{ id: 3, parentId: null, name: 'Root-M' }
		]
		const preEncryptedTree = await encryptRows(
			plainTree,
			{ enabled: true, key, fields: ['name'] },
			undefined,
			'id'
		)
		const treeDp = new CTreeClientDataProvider<any>({
			pageSize: 1,
			encryption: {
				enabled: true,
				key,
				fields: ['name'],
				preEncrypted: true,
				decryptedCache: true
			}
		})
		const treePopulateSpy = vi.spyOn(treeDp, 'populateDecryptedCache')
		await treeDp.setData(preEncryptedTree)

		expect(treePopulateSpy).not.toHaveBeenCalled()
		expect(treeDp.pageData.map((n: any) => n.name)).toEqual(['Root-Z'])
		expect(treeDp.getDecryptedRow(preEncryptedTree[2])).toBeUndefined()

		await treeDp.setFilter({ active: true, field: { name: 'Root-M' }, operator: EDataFilterOperator.Equal }, true)
		expect(treeDp.pageData.map((n: any) => n.name)).toEqual(['Root-M'])
	})

	it('prepareCreatedMutationRow handles disabled, preEncrypted, and encrypt-on-create', async () => {
		const disabledHost = createMockHost({ isEncryptionEnabled: false })
		expect(await prepareCreatedMutationRow(disabledHost, { id: 1 })).toEqual({ id: 1 })

		const preHost = createMockHost({
			encryption: { enabled: true, preEncrypted: true, decryptedCache: true }
		})
		const nodeMap = new Map()
		const item = { id: 1, __encrypted: true }
		expect(await prepareCreatedMutationRow(preHost, item, nodeMap)).toBe(item)
		expect(preHost.indexPreEncryptedRows).toHaveBeenCalled()
		expect(nodeMap.get(1)).toEqual({ id: 1, __encrypted: true, name: 'dec' })

		const encHost = createMockHost()
		const created = await prepareCreatedMutationRow(encHost, { id: 2, name: 'Alice' }, nodeMap)
		expect((created as any).__encrypted).toBe(true)
		expect(nodeMap.get(2)).toEqual({ id: 2, name: 'Alice' })
	})

	it('prepareUpdatedMutationRow handles disabled, preEncrypted, and cached/uncached rows', async () => {
		const disabledHost = createMockHost({ isEncryptionEnabled: false })
		expect(await prepareUpdatedMutationRow(disabledHost, { id: 1, a: 1 }, 1, { b: 2 })).toEqual({
			id: 1,
			a: 1,
			b: 2
		})

		const preHost = createMockHost({
			encryption: { enabled: true, preEncrypted: true, decryptedCache: true }
		})
		const nodeMap = new Map()
		const merged = await prepareUpdatedMutationRow(preHost, { id: 1, a: 1 }, 1, { b: 2 }, nodeMap)
		expect(merged).toEqual({ id: 1, a: 1, b: 2 })
		expect(nodeMap.get(1)).toEqual({ id: 1, a: 1, b: 2, name: 'dec' })

		const encHost = createMockHost()
		const updated = await prepareUpdatedMutationRow(encHost, { id: 3, __encrypted: true }, 3, { name: 'Bob' }, nodeMap)
		expect((updated as any).__encrypted).toBe(true)
		expect(nodeMap.get(3)).toMatchObject({ id: 3, name: 'Bob' })
	})

	it('resolveEncryptedSortValue handles null, decryptedCache, decryptedNodeMap, and rangeBuckets', () => {
		expect(resolveEncryptedSortValue(null, 'age', undefined, undefined, () => undefined)).toBeUndefined()
		expect(
			resolveEncryptedSortValue(
				{ id: 1, age: 10 },
				'age',
				undefined,
				{ enabled: true, decryptedCache: true },
				() => ({ age: 25 })
			)
		).toBe(25)

		const nodeMap = new Map([[1, { age: 30 }]])
		expect(
			resolveEncryptedSortValue(
				{ id: 1, age: 10 },
				'age',
				undefined,
				{ enabled: true, decryptedCache: true },
				() => undefined,
				undefined,
				nodeMap
			)
		).toBe(30)

		expect(
			resolveEncryptedSortValue(
				{ id: 1, age: { __encrypted: true }, age_bucket: 100 },
				'age',
				{ age: { type: 'stepped', step: 10 } },
				undefined,
				() => undefined
			)
		).toBe(100)

		expect(
			resolveEncryptedSortValue(
				{ id: 1, age: { __encrypted: true } },
				'age',
				{ age: { type: 'stepped', step: 10 } },
				undefined,
				() => undefined,
				{ getEntry: () => ({ bucket: 200 }) }
			)
		).toBe(200)
	})

	it('verifyEncryptedFilterCandidates handles empty, cached, uncached, and failed decryption', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => { })
		const host = createMockHost()
		expect(await verifyEncryptedFilterCandidates(host, [], {}, ['name'], () => false)).toEqual([])

		// Decryption fails -> warns once and skips encrypted candidate
		const failHost = createMockHost({
			decryptRows: vi.fn(async () => ({ rows: [], decrypted: false }))
		})
		const resFail = await verifyEncryptedFilterCandidates(
			failHost,
			[{ id: 1 }, { id: 2 }],
			{},
			['name'],
			() => true
		)
		expect(resFail).toEqual([])
		expect(warnSpy).toHaveBeenCalledTimes(1)

		// decryptedCache: false, decryption succeeds
		const noCacheHost = createMockHost({
			encryption: { enabled: true, decryptedCache: false, fields: ['name'] }
		})
		const resOk = await verifyEncryptedFilterCandidates(noCacheHost, [{ id: 1 }], {}, ['name'], () => false)
		expect(resOk).toEqual([{ id: 1 }])

		warnSpy.mockRestore()
	})
})
