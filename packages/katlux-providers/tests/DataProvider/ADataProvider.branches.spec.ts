import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator } from '../../services/types'

describe('ADataProvider base branch coverage', () => {
	it('handles setPageSize, setCurrentPage, hasMore, filter/sort resets, and subscribe lifecycle', async () => {
		const dp = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10
		})
		await dp.setData(Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` })))
		expect(dp.rowCount).toBe(25)
		expect(dp.hasMore).toBe(true)
		expect(dp.pageData).toHaveLength(10)

		await dp.setCurrentPage(2)
		expect(dp.currentPage).toBe(2)
		expect(dp.pageData[0]).toEqual({ id: 11, name: 'Item 11' })

		dp.setPageSize(5)
		expect(dp.pageSize).toBe(5)
		expect(dp.hasMore).toBe(true)
		expect(dp.pageData).toHaveLength(5)

		dp.setPageSize(0)
		expect(dp.pageSize).toBe(0)
		expect(dp.hasMore).toBe(false)
		expect(dp.pageData).toHaveLength(25)

		dp.setPageSize(5)
		expect(dp.pageSize).toBe(5)
		expect(dp.hasMore).toBe(true)
		expect(dp.pageData).toHaveLength(5)

		const listener = vi.fn()
		const unsub = dp.subscribe(listener)

		// Debounced filter/sort mark pending debounce and cancel cleanly
		dp.setFilter({ active: true, operator: EDataFilterOperator.Contains, field: { name: 'Item 1' } })
		expect(dp.hasPendingDebounce).toBe(true)
		dp.cancelPending()
		expect(dp.hasPendingDebounce).toBe(false)

		await dp.setFilter({ active: true, operator: EDataFilterOperator.Contains, field: { name: 'Item 1' } }, true)
		expect(dp.filter).toEqual({ active: true, operator: EDataFilterOperator.Contains, field: { name: 'Item 1' } })
		expect(dp.rowCount).toBe(11)
		expect(listener).toHaveBeenCalled()

		await dp.setSortList([{ field: 'id', direction: 'desc' }], true)
		expect(dp.sortList).toEqual([{ field: 'id', direction: 'desc' }])
		expect(dp.pageData[0]).toEqual({ id: 19, name: 'Item 19' })

		await dp.setFilter(null, true)
		expect(dp.filter).toBeNull()
		expect(dp.rowCount).toBe(25)
		expect(dp.pageData[0]).toEqual({ id: 25, name: 'Item 25' })

		await dp.setSortList([], true)
		expect(dp.sortList).toEqual([])
		expect(dp.pageData[0]).toEqual({ id: 1, name: 'Item 1' })

		const callCountBeforeUnsub = listener.mock.calls.length
		unsub()
		await dp.setCurrentPage(2)
		expect(dp.currentPage).toBe(2)
		expect(listener).toHaveBeenCalledTimes(callCountBeforeUnsub)
	})
})
