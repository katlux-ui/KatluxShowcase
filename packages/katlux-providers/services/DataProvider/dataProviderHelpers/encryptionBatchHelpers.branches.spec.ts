import { describe, it, expect, vi } from 'vitest'
import { prepareIncomingEncryptedRows, prepareCreatedMutationRow, prepareUpdatedMutationRow } from './encryptionBatchHelpers'

describe('encryptionBatchHelpers branch coverage', () => {
	const makeHost = (overrides: any = {}) => ({
		isEncryptionEnabled: true,
		encryption: { fields: ['secret'], decryptedCache: true },
		idKey: 'id',
		encryptRows: vi.fn(async (rows: any[]) => rows.map(r => ({ ...r, secret: { __encrypted: true } }))),
		encryptRowsChunked: vi.fn(async (rows: any[]) => rows.map(r => ({ ...r, secret: { __encrypted: true } }))),
		indexPreEncryptedRows: vi.fn(async () => {}),
		populateDecryptedCache: vi.fn(async () => {}),
		cacheDecryptedRow: vi.fn(),
		getDecryptedRow: vi.fn(),
		decryptRows: vi.fn(async (rows: any[]) => ({ rows, decrypted: true })),
		invalidateDecryptedRow: vi.fn(),
		...overrides
	})

	it('returns early when encryption is disabled or rows are empty', async () => {
		const host = makeHost({ isEncryptionEnabled: false })
		expect(await prepareIncomingEncryptedRows(host, [{ id: 1 }])).toEqual({
			rows: [{ id: 1 }],
			preEncrypted: false,
			stale: false
		})
		expect(await prepareIncomingEncryptedRows(makeHost(), [])).toEqual({
			rows: [],
			preEncrypted: false,
			stale: false
		})
	})

	it('handles pre-encrypted rows with searchIndex and stale check', async () => {
		let stale = false
		const host = makeHost({
			searchIndex: {},
			indexPreEncryptedRows: vi.fn(async () => { stale = true })
		})
		const rows = [{ id: 1, secret: { __encrypted: true } }]
		const res = await prepareIncomingEncryptedRows(host, rows, { isStale: () => stale })
		expect(res.preEncrypted).toBe(true)
		expect(res.stale).toBe(true)
	})

	it('handles plaintext rows by encrypting and caching', async () => {
		const host = makeHost()
		const nodeMap = new Map()
		const rows = [{ id: 1, secret: 'plain' }]
		const res = await prepareIncomingEncryptedRows(host, rows, { decryptedNodeMap: nodeMap })
		expect(res.preEncrypted).toBe(false)
	})

	it('handles chunkedOptions, populateCache, and requireConfiguredFields', async () => {
		const host = makeHost()
		const rows = [{ id: 1, secret: 'plain' }]
		const res = await prepareIncomingEncryptedRows(host, rows, {
			chunkedOptions: { chunkSize: 10 },
			populateCache: true,
			requireConfiguredFields: true
		})
		expect(res.preEncrypted).toBe(false)
		expect(host.encryptRowsChunked).toHaveBeenCalled()
	})

	it('prepareCreatedMutationRow and prepareUpdatedMutationRow cover disabled, preEncrypted, and plaintext encryption', async () => {
		const disabledHost = makeHost({ isEncryptionEnabled: false })
		expect(await prepareCreatedMutationRow(disabledHost, { id: 1 })).toEqual({ id: 1 })
		expect(await prepareUpdatedMutationRow(disabledHost, { id: 1, a: 1 }, 1, { a: 2 })).toEqual({ id: 1, a: 2 })

		const preEncHost = makeHost({
			encryption: { fields: ['secret'], decryptedCache: true, preEncrypted: true },
			searchIndex: {},
			getDecryptedRow: vi.fn(() => ({ id: 1, secret: 'dec' })),
		})
		const nodeMap = new Map()
		await prepareCreatedMutationRow(preEncHost, { id: 1, secret: { __encrypted: true } }, nodeMap)
		await prepareUpdatedMutationRow(preEncHost, { id: 1, secret: { __encrypted: true } }, 1, { secret: { __encrypted: true } }, nodeMap)

		const plainHost = makeHost()
		await prepareCreatedMutationRow(plainHost, { id: 2, secret: 'hello' }, nodeMap)
		await prepareUpdatedMutationRow(plainHost, { id: 2, secret: 'hello' }, 2, { secret: 'world' }, nodeMap)
	})
})

