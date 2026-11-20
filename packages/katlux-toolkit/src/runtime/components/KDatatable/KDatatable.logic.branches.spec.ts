import { describe, it, expect, vi } from 'vitest'
import { ref, shallowRef, nextTick } from 'vue'
import { CFlatClientDataProvider, EDataFilterOperator } from '@katlux/providers'
import { useKDatatableLogic } from './KDatatable.logic'

describe('useKDatatableLogic branch coverage', () => {
	const makeProvider = (data = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` }))) => {
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(data)
		return dp
	}

	it('handles getRowKey fallbacks (idKey, id, _id, index)', () => {
		const dp = makeProvider([])
		;(dp as any).idKey = 'customId'
		const { getRowKey } = useKDatatableLogic({ dataProvider: dp })

		expect(getRowKey({ customId: 'c1', id: 'i1', _id: 'u1' }, 0)).toBe('c1')
		expect(getRowKey({ id: 'i1', _id: 'u1' }, 1)).toBe('i1')
		expect(getRowKey({ _id: 'u1' }, 2)).toBe('u1')
		expect(getRowKey({ name: 'no-id' }, 3)).toBe(3)
		expect(getRowKey(null, 4)).toBe(4)
	})

	it('warns and overrides selectAllScope="page" to "dataset" when virtualScroll is true', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const dp = makeProvider()
		const selectAllScope = ref<'page' | 'dataset'>('page')
		const { selectAllScope: internalScope } = useKDatatableLogic({
			dataProvider: dp,
			virtualScroll: true,
			selectAllScope: selectAllScope as any
		})
		expect(warnSpy).toHaveBeenCalled()
		// When non-ref prop is passed:
		const props = { dataProvider: dp, virtualScroll: true, selectAllScope: 'page' as 'page' | 'dataset' }
		const logic2 = useKDatatableLogic(props)
		expect(logic2.selectAllScope.value).toBe('dataset')
		expect(internalScope.value).toBe('page') // ref was passed directly
		warnSpy.mockRestore()
	})

	it('syncs external non-ref props and emits provider changes', async () => {
		const dp = makeProvider()
		const emit = vi.fn()
		const reactiveProps = shallowRef({
			dataProvider: dp,
			currentPage: 1,
			pageSize: 10,
			sortList: [] as any[],
			filter: null as any,
			selectedRows: [] as any[],
			selectAll: false,
			selectAllScope: 'page' as 'page' | 'dataset',
			unselectedRows: [] as any[]
		})

		const logic = useKDatatableLogic(reactiveProps.value, emit as any)

		logic.setCurrentPage(2)
		await nextTick()
		expect(emit).toHaveBeenCalledWith('update:currentPage', 2)

		logic.setPageSize(20)
		logic.setSortList([{ field: 'name', direction: 'asc' }])
		logic.selectAll.value = true
		await nextTick()

		expect(emit).toHaveBeenCalledWith('update:currentPage', 2)
		expect(emit).toHaveBeenCalledWith('update:pageSize', 20)
		expect(emit).toHaveBeenCalledWith('update:sortList', [{ field: 'name', direction: 'asc' }])
		expect(emit).toHaveBeenCalledWith('update:selectAll', true)

		// Filter change resets selectAll
		const filterPayload = { field: { name: 'A' }, operator: EDataFilterOperator.Equal, active: true }
		logic.setFilter(filterPayload)
		await nextTick()
		expect(logic.selectAll.value).toBe(false)
		expect(emit).toHaveBeenCalledWith('update:filter', filterPayload)

		// Toggle selectAll off in page scope
		logic.selectAll.value = true
		await nextTick()
		logic.selectAll.value = false
		await nextTick()
		expect(logic.selectedRows.value).toEqual([])
	})

	it('handles dataset scope and virtualScroll target row resolution', async () => {
		const dp = makeProvider()
		const emit = vi.fn()
		const logic = useKDatatableLogic({
			dataProvider: dp,
			virtualScroll: true,
			selectAllScope: 'dataset'
		}, emit as any)

		logic.setCurrentPage(2)
		await nextTick()
		// virtualScroll suppresses update:currentPage
		expect(emit).not.toHaveBeenCalledWith('update:currentPage', 2)

		logic.selectAll.value = true
		await nextTick()
		expect(logic.selectedRows.value).toEqual([])
		expect(logic.unselectedRows.value).toEqual([])
	})
})
