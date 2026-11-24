import { describe, it, expect, vi } from 'vitest'
import { ref, nextTick } from 'vue'
import { useKDatatableLogic } from './KDatatable.logic'
import { CFlatClientDataProvider } from '@katlux/providers'

describe('KDatatable.logic — extra branch coverage', () => {
	it('overrides selectAllScope="page" to "dataset" when virtualScroll is true', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const dp = new CFlatClientDataProvider()
		await dp.setData([{ id: 1 }, { id: 2 }])
		const props: any = {
			dataProvider: dp,
			virtualScroll: true,
			selectAllScope: 'page',
		}
		const emit = vi.fn()
		const logic = useKDatatableLogic(props, emit)
		expect(logic.selectAllScope.value).toBe('dataset')
		expect(warnSpy).toHaveBeenCalled()
		warnSpy.mockRestore()
	})

	it('getRowKey resolves idKey, id, _id, and falls back to index', () => {
		const dp = new CFlatClientDataProvider()
		const logic = useKDatatableLogic({ dataProvider: dp })
		expect(logic.getRowKey({ id: 10 }, 0)).toBe(10)
		expect(logic.getRowKey({ _id: 'abc' }, 1)).toBe('abc')
		expect(logic.getRowKey({ name: 'x' }, 2)).toBe(2)
	})

	it('handles page-scoped selectAll toggle true and false', async () => {
		const dp = new CFlatClientDataProvider()
		await dp.setData([{ id: 1 }, { id: 2 }])
		await dp.loadPageData()
		const emit = vi.fn()
		const logic = useKDatatableLogic({ dataProvider: dp, selectAllScope: 'page' }, emit)

		logic.selectAll.value = true
		await nextTick()
		expect(emit).toHaveBeenCalledWith('update:selectAll', true)

		logic.selectAll.value = false
		await nextTick()
		expect(emit).toHaveBeenCalledWith('update:selectAll', false)
	})

	it('handles dataset-scoped selectAll toggle and resets on filter change', async () => {
		const dp = new CFlatClientDataProvider()
		await dp.setData([{ id: 1 }, { id: 2 }])
		await dp.loadPageData()
		const emit = vi.fn()
		const logic = useKDatatableLogic({ dataProvider: dp, selectAllScope: 'dataset' }, emit)

		logic.selectAll.value = true
		await nextTick()
		expect(logic.selectedRows.value).toEqual([])
		expect(logic.unselectedRows.value).toEqual([])

		await logic.setFilter({ field: { id: 1 }, operator: 'eq' as any, active: true })
		await nextTick()
		expect(logic.selectAll.value).toBe(false)
	})

	it('supports ref props for selectedRows, selectAll, selectAllScope, unselectedRows', async () => {
		const dp = new CFlatClientDataProvider()
		await dp.setData([{ id: 1 }])
		const selectedRows = ref([{ id: 1 }])
		const selectAll = ref(true)
		const selectAllScope = ref<'page' | 'dataset'>('page')
		const unselectedRows = ref([])
		const emit = vi.fn()
		const logic = useKDatatableLogic(
			{ dataProvider: dp, selectedRows: selectedRows as any, selectAll: selectAll as any, selectAllScope: selectAllScope as any, unselectedRows: unselectedRows as any },
			emit
		)
		expect(logic.selectedRows.value).toEqual([{ id: 1 }])
		expect(logic.selectAll.value).toBe(true)
		selectAllScope.value = 'dataset'
		await nextTick()
		expect(emit).toHaveBeenCalledWith('update:selectAllScope', 'dataset')
	})
})
