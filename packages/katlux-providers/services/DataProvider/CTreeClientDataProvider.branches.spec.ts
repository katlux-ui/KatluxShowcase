import { describe, it, expect, vi } from 'vitest'
import { CTreeClientDataProvider } from './CTreeClientDataProvider'

describe('CTreeClientDataProvider branch coverage', () => {
	it('handles loadBatch, ensureRangeLoaded, loadRange, resolveRangeRows, getWindowRows, and batch status helpers', async () => {
		const onBatchLoaded = vi.fn()
		const dp = new CTreeClientDataProvider({
			pageSize: 2,
			batchSize: 2,
			batchLoad: 'onDemand',
			onBatchLoaded
		})

		const rows = [
			{ id: 1, parentId: null, name: 'R1' },
			{ id: 2, parentId: 1, name: 'C1' },
			{ id: 3, parentId: null, name: 'R2' },
			{ id: 4, parentId: 3, name: 'C2' }
		]
		dp.setData(rows)

		expect(dp.hasMissingBatches()).toBe(true)
		expect(dp.isBatchLoaded(1)).toBe(true)
		expect(dp.isBatchLoaded(2)).toBe(false)
		expect(dp.isFullyLoaded()).toBe(false)

		await dp.loadRange(2, 4)

		// Out of bounds / invalid ranges
		expect(await dp.resolveRangeRows(3, 1)).toEqual([])
		expect(await dp.resolveRangeRows(-1, 2)).toEqual([])

		const windowRows = await dp.getWindowRows(0, 4)
		expect(windowRows.length).toBeGreaterThanOrEqual(1)

		// Non-onDemand hasMissingBatches
		const dpAll = new CTreeClientDataProvider({ pageSize: 2, batchLoad: 'all' })
		expect(dpAll.hasMissingBatches()).toBe(false)
	})
})
