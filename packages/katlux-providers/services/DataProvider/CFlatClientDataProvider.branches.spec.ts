import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from './CFlatClientDataProvider'

describe('CFlatClientDataProvider branch coverage', () => {
	it('handles loadBatch, ensureRangeLoaded, loadRange, resolveRangeRows, getWindowRows, and batch status helpers', async () => {
		const onBatchLoaded = vi.fn()
		const dp = new CFlatClientDataProvider({
			pageSize: 2,
			batchSize: 2,
			batchLoad: 'onDemand',
			onBatchLoaded
		})

		const rows = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` }))
		dp.setData(rows)

		expect(dp.hasMissingBatches()).toBe(true)
		expect(dp.isBatchLoaded(1)).toBe(true)
		expect(dp.isBatchLoaded(2)).toBe(false)
		expect(dp.isFullyLoaded()).toBe(false)

		await dp.loadRange(2, 4)
		expect(dp.isBatchLoaded(2)).toBe(true)

		// Out of bounds / invalid ranges
		expect(await dp.resolveRangeRows(3, 1)).toEqual([])
		expect(await dp.resolveRangeRows(-1, 2)).toEqual([])

		const windowRows = await dp.getWindowRows(0, 4)
		expect(windowRows).toHaveLength(4)

		// Non-onDemand hasMissingBatches
		const dpAll = new CFlatClientDataProvider({ pageSize: 2, batchLoad: 'all' })
		expect(dpAll.hasMissingBatches()).toBe(false)
	})
})

