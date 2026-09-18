import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from './CFlatClientDataProvider'
import { EDataFilterOperator } from '../types'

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
		expect(state.selectedRows).toEqual([])
		expect(state.selectAll).toBe(false)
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
			pageSize: 1,
			selectedRows: [{ id: 3, group: 'A' }],
			selectAll: false
		}, { immediate: true })

		expect(dp.currentPage).toBe(2)
		expect(dp.pageSize).toBe(1)
		expect(dp.selectedRows).toEqual([{ id: 3, group: 'A' }])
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
})
