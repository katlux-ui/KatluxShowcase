import { describe, it, expect, vi } from 'vitest'
import { reactive, nextTick } from 'vue'
import { CFlatClientDataProvider, EDataFilterOperator } from '@katlux/providers'
import { useKDatatableLogic } from './KDatatable.logic'

describe('KDatatable.logic branch coverage', () => {
	it('getRowKey resolves custom idKey, id, _id, and index fallback', () => {
		const dp = new CFlatClientDataProvider({ idKey: 'uid', data: [] })
		const { getRowKey } = useKDatatableLogic({ dataProvider: dp })
		expect(getRowKey({ uid: 'u1' }, 0)).toBe('u1')
		expect(getRowKey({ id: 2 }, 1)).toBe(2)
		expect(getRowKey({ _id: 'm3' }, 2)).toBe('m3')
		expect(getRowKey({}, 7)).toBe(7)
		expect(getRowKey(null, 8)).toBe(8)
	})

	it('overrides selectAllScope="page" to "dataset" when virtualScroll is true', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const dp = new CFlatClientDataProvider({ data: [{ id: 1 }, { id: 2 }] })
		const props = reactive({
			dataProvider: dp,
			virtualScroll: true,
			selectAllScope: 'page' as 'page' | 'dataset'
		})
		const { selectAllScope } = useKDatatableLogic(props)
		expect(selectAllScope.value).toBe('dataset')
		expect(warnSpy).toHaveBeenCalled()

		props.selectAllScope = 'dataset'
		await nextTick()
		props.selectAllScope = 'page'
		await nextTick()
		expect(selectAllScope.value).toBe('dataset')
		warnSpy.mockRestore()
	})

	it('handles page-scoped selectAll toggle and dataset-scoped selectAll toggle', async () => {
		const dp = new CFlatClientDataProvider({
			data: [
				{ id: 1, name: 'A' },
				{ id: 2, name: 'B' }
			],
			pageSize: 10
		})
		const emit = vi.fn()
		const { selectAll, selectedRows, selectAllScope } = useKDatatableLogic(
			{ dataProvider: dp, selectAllScope: 'page' },
			emit as any
		)
		dp.setData([
			{ id: 1, name: 'A' },
			{ id: 2, name: 'B' }
		])
		await dp.loadPageData()
		await nextTick()

		selectAll.value = true
		await nextTick()
		expect(selectedRows.value).toHaveLength(2)

		selectAll.value = false
		await nextTick()
		expect(selectedRows.value).toHaveLength(0)

		selectAllScope.value = 'dataset'
		await nextTick()
		selectAll.value = true
		await nextTick()
		expect(selectedRows.value).toEqual([])
	})

	it('syncs external props to provider and resets selectAll on filter change', async () => {
		const dp = new CFlatClientDataProvider({
			data: [
				{ id: 1, name: 'Alice' },
				{ id: 2, name: 'Bob' }
			],
			pageSize: 1
		})
		await dp.refreshData()
		await dp.loadPageData()
		const emit = vi.fn()
		const props = reactive({
			dataProvider: dp,
			currentPage: 1,
			pageSize: 1,
			sortList: [] as any[],
			filter: null as any
		})
		const { selectAll, setFilter } = useKDatatableLogic(props, emit as any)

		props.currentPage = 2
		props.pageSize = 2
		props.sortList = [{ field: 'name', order: 'asc' as any }]
		await nextTick()

		selectAll.value = true
		await nextTick()

		await setFilter({ operator: EDataFilterOperator.Equal, field: { name: 'Alice' } })
		await nextTick()
		expect(selectAll.value).toBe(false)
		expect(emit).toHaveBeenCalledWith('update:selectAll', false)
	})
})
