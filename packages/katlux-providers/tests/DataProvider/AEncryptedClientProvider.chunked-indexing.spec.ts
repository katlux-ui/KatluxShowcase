import { describe, it, expect, vi, afterEach } from 'vitest'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator } from '#providers/types'

describe('AEncryptedClientProvider Chunked Search Indexing', () => {
	const AES_KEY = 'chunked-idx-aes-key-32bytes-test!'
	const HMAC_KEY = 'chunked-idx-hmac-key-32bytes-tst!'

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('bounds concurrent row indexing in chunks with event-loop yields instead of unbounded Promise.all', async () => {
		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: AES_KEY,
				hmacKey: HMAC_KEY,
				kdfIterations: 1000,
				fields: ['email', 'name'],
				blindIndexFields: ['email'],
				trigramFields: ['name']
			}
		})

		const searchIndex = provider.searchIndex!
		expect(searchIndex).toBeDefined()

		let activeConcurrent = 0
		let maxConcurrent = 0
		const origIndexRow = searchIndex.indexRow.bind(searchIndex)
		const indexRowSpy = vi.spyOn(searchIndex, 'indexRow').mockImplementation(async (row, plain) => {
			activeConcurrent++
			if (activeConcurrent > maxConcurrent) {
				maxConcurrent = activeConcurrent
			}
			try {
				return await origIndexRow(row, plain)
			} finally {
				activeConcurrent--
			}
		})

		const rows = Array.from({ length: 260 }, (_, i) => ({
			id: i + 1,
			email: `user${i}@example.com`,
			name: `Employee ${i % 15} Anderson`
		}))

		await provider.setData(rows)

		expect(indexRowSpy).toHaveBeenCalledTimes(260)
		// Concurrency must be bounded to chunk size (100), never 260 at once
		expect(maxConcurrent).toBeGreaterThan(0)
		expect(maxConcurrent).toBeLessThanOrEqual(100)

		// Verify search parity after chunked indexing
		await provider.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { email: 'user175@example.com' },
			active: true
		}, true)
		expect(provider.rowCount).toBe(1)
		expect((provider.pageData[0] as any).email).toBe('user175@example.com')

		await provider.setFilter({
			operator: EDataFilterOperator.Contains,
			field: { name: 'Anderson' },
			active: true
		}, true)
		expect(provider.rowCount).toBe(260)
	})

	it('respects yieldStrategy and chunkSize during setDataChunked indexing', async () => {
		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: AES_KEY,
				hmacKey: HMAC_KEY,
				kdfIterations: 1000,
				fields: ['name', 'amount'],
				trigramFields: ['name'],
				rangeBuckets: {
					amount: { type: 'stepped', step: 500, min: 0, max: 5000, sensitivity: 'standard' }
				}
			}
		})

		const searchIndex = provider.searchIndex!
		let activeConcurrent = 0
		let maxConcurrent = 0
		const origIndexRow = searchIndex.indexRow.bind(searchIndex)
		vi.spyOn(searchIndex, 'indexRow').mockImplementation(async (row, plain) => {
			activeConcurrent++
			if (activeConcurrent > maxConcurrent) maxConcurrent = activeConcurrent
			try {
				return await origIndexRow(row, plain)
			} finally {
				activeConcurrent--
			}
		})

		const rows = Array.from({ length: 150 }, (_, i) => ({
			id: i + 1,
			name: `Item ${i % 10} Alpha`,
			amount: (i % 10) * 500
		}))

		const progressCalls: number[] = []
		await provider.setDataChunked(rows, {
			chunkSize: 60,
			yieldStrategy: 'microtask',
			onProgress: (p) => progressCalls.push(p.percent)
		})

		expect(maxConcurrent).toBeLessThanOrEqual(60)
		expect(progressCalls[progressCalls.length - 1]).toBe(100)

		await provider.setFilter({
			operator: EDataFilterOperator.And,
			field: [
				{ operator: EDataFilterOperator.Contains, field: { name: 'Alpha' }, active: true },
				{ operator: EDataFilterOperator.GreaterThanOrEqual, field: { amount: 4000 }, active: true }
			],
			active: true
		}, true)
		expect(provider.rowCount).toBe(30)
	})
})
