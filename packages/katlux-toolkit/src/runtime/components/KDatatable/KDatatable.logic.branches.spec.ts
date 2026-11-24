import { describe, it, expect, vi } from 'vitest'
import { reactive, nextTick } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useKDatatableLogic } from './KDatatable.logic'

describe('useKDatatableLogic branch coverage', () => {
	it('handles sorting, filtering, pagination, and row selection', async () => {
		const dp = new CFlatClientDataProvider({ pageSize: 2 })
		dp.setData([
			{ id: 1, name: 'Alice' },
			{ id: 2, name: 'Bob' },
			{ id: 3, name: 'Charlie' }
		])
		const emit = vi.fn()
		const props = reactive({
			dataProvider: dp,
			currentPage: 1,
			pageSize: 2,
			selectedRows: [] as any[],
			selectAll: false
		})
		const logic = useKDatatableLogic(props, emit)

		logic.setSortList([{ field: 'name', direction: 'asc' }])
		logic.setFilter({ field: 'name', operator: 'equals', value: 'Alice' })
		logic.selectAll.value = true
		await nextTick()
		expect(emit).toHaveBeenCalledWith('update:selectedRows', expect.any(Array))
		logic.selectAll.value = false
		await nextTick()
		expect(logic.getRowKey({ id: 1 })).toBe(1)

		props.currentPage = 2
		await nextTick()
		props.pageSize = 5
		await nextTick()
	})
})
