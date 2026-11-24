import { describe, it, expect, vi } from 'vitest'
import {
	prepareCreatedMutationRow,
	prepareUpdatedMutationRow,
	resolveEncryptedSortValue,
	verifyEncryptedFilterCandidates,
	type IProviderEncryptionHost
} from '../../../services/DataProvider/dataProviderHelpers/encryptionBatchHelpers'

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
		expect(nodeMap.get(1)).toBeDefined()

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
		expect(resOk).toHaveLength(1)

		warnSpy.mockRestore()
	})
})
