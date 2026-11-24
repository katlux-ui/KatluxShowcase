import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator } from '../../services/types'

describe('ADataProvider State Management & Two-Way Sync (Tier 1)', () => {
	it('should return snapshot via getState()', () => {
		const dp = new CFlatClientDataProvider({ pageSize: 5, currentPage: 1 })
		dp.setData([
			{ id: 1, name: 'Alpha' },
			{ id: 2, name: 'Beta' },
		])

		const state = dp.getState()
		expect(state.currentPage).toBe(1)
		expect(state.pageSize).toBe(5)
		expect(state.rowCount).toBe(2)
		expect(state.filter).toBeNull()
		expect(state.sortList).toEqual([])
	})

	it('should batch-update state via setState() without multiple page loads', () => {
		const dp = new CFlatClientDataProvider({ pageSize: 2 })
		dp.setData([
			{ id: 1, group: 'A' },
			{ id: 2, group: 'B' },
			{ id: 3, group: 'A' },
			{ id: 4, group: 'B' },
		])

		const loadSpy = vi.spyOn(dp, 'loadPageData')

		dp.setState({
			currentPage: 2,
			pageSize: 1
		}, { immediate: true })

		expect(dp.currentPage).toBe(2)
		expect(dp.pageSize).toBe(1)
		// Batched load: exactly 1 load call
		expect(loadSpy).toHaveBeenCalledTimes(1)
	})

	it('should notify state change listeners with changed keys via onStateChange()', () => {
		const dp = new CFlatClientDataProvider()
		dp.setData([{ id: 1 }, { id: 2 }])

		const stateListener = vi.fn()
		const unsubscribe = dp.onStateChange(stateListener)

		dp.setState({
			currentPage: 2,
			pageSize: 20
		})

		expect(stateListener).toHaveBeenCalled()
		const [state, changedKeys] = stateListener.mock.calls[0]
		expect(state.currentPage).toBe(2)
		expect(state.pageSize).toBe(20)
		expect(changedKeys).toContain('currentPage')
		expect(changedKeys).toContain('pageSize')

		unsubscribe()
		dp.setState({ currentPage: 1 })
		expect(stateListener).toHaveBeenCalledTimes(1) // No further calls after unsubscribe
	})

	it('should serialize and deserialize provider state', () => {
		const dp1 = new CFlatClientDataProvider({ pageSize: 15 })
		dp1.filter = {
			operator: EDataFilterOperator.Equal,
			field: { status: 'active' },
			active: true
		}
		dp1.sortList = [{ field: 'name', direction: 'desc' }]
		dp1.setCurrentPage(3)

		const serialized = dp1.serializeState()
		expect(typeof serialized).toBe('string')

		const dp2 = new CFlatClientDataProvider()
		dp2.deserializeState(serialized, { immediate: true })

		expect(dp2.currentPage).toBe(3)
		expect(dp2.pageSize).toBe(15)
		expect(dp2.filter).toEqual({
			operator: EDataFilterOperator.Equal,
			field: { status: 'active' },
			active: true
		})
		expect(dp2.sortList).toEqual([{ field: 'name', direction: 'desc' }])
	})

	it('should increment stateVersion and trigger specific event listeners on sort, filter, and data updates', () => {
		const dp = new CFlatClientDataProvider({ pageSize: 5 })
		const initialVersion = dp.stateVersion

		const sortSpy = vi.fn()
		const filterSpy = vi.fn()
		const dataSpy = vi.fn()

		const unsubSort = dp.onSortChanged(sortSpy)
		const unsubFilter = dp.onFilterChanged(filterSpy)
		const unsubData = dp.onDataChanged(dataSpy)

		dp.setData([{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }])
		expect(dp.stateVersion).toBeGreaterThan(initialVersion)
		expect(dataSpy).toHaveBeenCalledWith([{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }])

		const v1 = dp.stateVersion
		dp.setSortList([{ field: 'name', direction: 'desc' }], true)
		expect(dp.stateVersion).toBeGreaterThan(v1)
		expect(sortSpy).toHaveBeenCalledWith([{ field: 'name', direction: 'desc' }])

		const v2 = dp.stateVersion
		dp.setFilter({ field: { name: 'Alice' }, operator: EDataFilterOperator.Equal, active: true }, true)
		expect(dp.stateVersion).toBeGreaterThan(v2)
		expect(filterSpy).toHaveBeenCalledWith(expect.objectContaining({ active: true }))

		unsubSort()
		unsubFilter()
		unsubData()

		const v3 = dp.stateVersion
		dp.setSortList([], true)
		expect(sortSpy).toHaveBeenCalledTimes(1) // No new calls after unsubscribe
		expect(dp.stateVersion).toBeGreaterThan(v3)
	})

	it('BUG-105: loadMore() aliases nextPage() and hasMore reflects (currentPage * pageSize) < rowCount', async () => {
		const dp = new CFlatClientDataProvider({ pageSize: 2, currentPage: 1 })
		await dp.setData([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }])

		expect(dp.currentPage).toBe(1)
		expect(dp.hasMore).toBe(true)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([1, 2])

		await dp.loadMore()
		expect(dp.currentPage).toBe(2)
		expect(dp.hasMore).toBe(true)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([3, 4])

		await dp.loadMore()
		expect(dp.currentPage).toBe(3)
		expect(dp.hasMore).toBe(false)
		expect(dp.pageData.map((r: any) => r.id)).toEqual([5])

		// Calling loadMore() when hasMore is false is a no-op
		await dp.loadMore()
		expect(dp.currentPage).toBe(3)
	})

	it('TASK-100: preserves selection fields (selectedRows, selectAll, unselectedRows, selectAllScope) through getState, setState, and serialization', () => {
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		const row1 = { id: 1, name: 'Alice' }
		const row2 = { id: 2, name: 'Bob' }

		dp.setState({
			selectedRows: [row1],
			selectAll: true,
			unselectedRows: [row2],
			selectAllScope: 'all'
		})

		const state = dp.getState()
		expect(state.selectedRows).toEqual([row1])
		expect(state.selectAll).toBe(true)
		expect(state.unselectedRows).toEqual([row2])
		expect(state.selectAllScope).toBe('all')

		const serialized = dp.serializeState()
		const dp2 = new CFlatClientDataProvider({ pageSize: 10 })
		dp2.deserializeState(serialized)

		const state2 = dp2.getState()
		expect(state2.selectedRows).toEqual([row1])
		expect(state2.selectAll).toBe(true)
		expect(state2.unselectedRows).toEqual([row2])
		expect(state2.selectAllScope).toBe('all')
	})
})


