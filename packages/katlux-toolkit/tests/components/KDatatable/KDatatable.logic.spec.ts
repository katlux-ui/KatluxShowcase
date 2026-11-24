import { describe, it, expect, vi } from 'vitest'
import { ref, reactive, nextTick } from 'vue'
import { useKDatatableLogic } from '#toolkit/components/KDatatable/KDatatable.logic'
import { CFlatClientDataProvider, EDataFilterOperator } from '@katlux/providers'
import type { IDataFilter } from '@katlux/providers'

describe('useKDatatableLogic', () => {
  describe('useKDatatableLogic Unit Tests', () => {
  	it('manages selectAll as a boolean flag without populating selectedRows array in dataset scope', async () => {
  		const pageData = ref([{ id: 1, name: 'Row 1' }, { id: 2, name: 'Row 2' }])
  		const selectedRows = ref<any[]>([])
  		const selectAll = ref(false)

  		const mockProvider = {
  			pageData,
  		} as any

  		useKDatatableLogic({
  			dataProvider: mockProvider,
  			selectedRows: selectedRows as any,
  			selectAll: selectAll as any,
  			selectAllScope: 'dataset',
  		})

  		expect(selectedRows.value.length).toBe(0)
  		expect(selectAll.value).toBe(false)

  		// Toggle selectAll to true (fast flag without row duplication)
  		selectAll.value = true
  		await new Promise(r => setTimeout(r, 10))
  		expect(selectAll.value).toBe(true)
  		expect(selectedRows.value.length).toBe(0)

  		// Page change: selectAll flag is preserved across pages for client/server providers
  		pageData.value = [{ id: 3, name: 'Row 3' }, { id: 4, name: 'Row 4' }]
  		await new Promise(r => setTimeout(r, 10))
  		expect(selectAll.value).toBe(true)
  	})

  	it('getRowKey extracts id, custom idKey, or fallback index', () => {
  		const mockProvider = {
  			pageData: [],
  			idKey: 'customKey'
  		} as any

  		const { getRowKey } = useKDatatableLogic({ dataProvider: mockProvider })

  		expect(getRowKey({ customKey: 'ABC' }, 0)).toBe('ABC')
  		expect(getRowKey({ id: 99 }, 1)).toBe(99)
  		expect(getRowKey({ _id: 'mongo123' }, 2)).toBe('mongo123')
  		expect(getRowKey({}, 3)).toBe(3)
  	})

  	it('tracks reactivity with real CFlatClientDataProvider', async () => {
  		const { CFlatClientDataProvider } = await import('@katlux/providers')
  		const { computed } = await import('vue')
  		const provider = new CFlatClientDataProvider()
  		provider.setData([{ id: 1, name: 'Item 1' }])

  		const { selectedRows } = useKDatatableLogic({ dataProvider: provider })
  		const templateProps = computed(() => ({ selectedRows: selectedRows.value }))

  		expect(templateProps.value.selectedRows).toEqual([])

  		selectedRows.value = [{ id: 1, name: 'Item 1' }]
  		expect(templateProps.value.selectedRows).toEqual([{ id: 1, name: 'Item 1' }])
  	})

  	it('supports two-way binding for currentPage, pageSize, and sorting', async () => {
  		const { CFlatClientDataProvider } = await import('@katlux/providers')
  		const provider = new CFlatClientDataProvider({ pageSize: 2 })
  		provider.setData([
  			{ id: 1, name: 'A' },
  			{ id: 2, name: 'B' },
  			{ id: 3, name: 'C' },
  			{ id: 4, name: 'D' },
  		])

  		const emitFn = vi.fn()
  		const { currentPage, pageSize, setCurrentPage } = useKDatatableLogic({
  			dataProvider: provider,
  			currentPage: 1,
  			pageSize: 2
  		}, emitFn as any)

  		expect(currentPage.value).toBe(1)
  		expect(pageSize.value).toBe(2)

  		// Change page via datatable/provider
  		setCurrentPage(2)
  		await new Promise(r => setTimeout(r, 10))
  		expect(emitFn).toHaveBeenCalledWith('update:currentPage', 2)
  	})

  	it('maintains explicit selectedRows array across page changes (multi-page retention)', async () => {
  		const { CFlatClientDataProvider } = await import('@katlux/providers')
  		const provider = new CFlatClientDataProvider({ pageSize: 2 })
  		provider.setData([
  			{ id: 1, name: 'Row 1' },
  			{ id: 2, name: 'Row 2' },
  			{ id: 3, name: 'Row 3' },
  			{ id: 4, name: 'Row 4' },
  		])

  		const { selectedRows, setCurrentPage } = useKDatatableLogic({ dataProvider: provider })

  		// Step 1: User selects row 1 on page 1
  		selectedRows.value = [{ id: 1, name: 'Row 1' }]
  		expect(selectedRows.value).toHaveLength(1)

  		// Step 2: Navigate to page 2 - selections are retained!
  		setCurrentPage(2)
  		await new Promise(r => setTimeout(r, 10))
  		expect(selectedRows.value).toHaveLength(1)
  		expect(selectedRows.value[0].id).toBe(1)

  		// Step 3: Select row 3 on page 2
  		selectedRows.value = [...selectedRows.value, { id: 3, name: 'Row 3' }]
  		expect(selectedRows.value).toHaveLength(2)
  		expect(selectedRows.value.map(r => r.id)).toEqual([1, 3])
  	})

  	it('supports selectAllScope and unselectedRows synchronization (Option B)', async () => {
  		const { CFlatClientDataProvider } = await import('@katlux/providers')
  		const provider = new CFlatClientDataProvider()
  		provider.setData([
  			{ id: 1, name: 'A' },
  			{ id: 2, name: 'B' },
  		])

  		const emitFn = vi.fn()
  		const { selectAllScope, unselectedRows } = useKDatatableLogic({
  			dataProvider: provider,
  			selectAllScope: 'dataset',
  		}, emitFn as any)

  		expect(selectAllScope.value).toBe('dataset')
  		expect(unselectedRows.value).toEqual([])

  		unselectedRows.value = [{ id: 1, name: 'A' }]
  		await new Promise(r => setTimeout(r, 10))

  		expect(emitFn).toHaveBeenCalledWith('update:unselectedRows', [{ id: 1, name: 'A' }])
  		expect(unselectedRows.value).toEqual([{ id: 1, name: 'A' }])
  	})

  	it('overrides selectAllScope to "dataset" and warns when virtualScroll is true with selectAllScope="page"', async () => {
  		const { CFlatClientDataProvider } = await import('@katlux/providers')
  		const provider = new CFlatClientDataProvider()
  		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

  		const { selectAllScope } = useKDatatableLogic({
  			dataProvider: provider,
  			virtualScroll: true,
  			selectAllScope: 'page',
  		})

  		expect(warnSpy).toHaveBeenCalledWith(
  			expect.stringContaining('virtualScroll is enabled with selectAllScope="page"')
  		)
  		expect(selectAllScope.value).toBe('dataset')
  		warnSpy.mockRestore()
  	})

  	it('emits update:filter only when filter value actually changes', async () => {
  		const { CFlatClientDataProvider, EDataFilterOperator } = await import('@katlux/providers')
  		const provider = new CFlatClientDataProvider()
  		provider.setData([{ id: 1, name: 'Alice' }])

  		const emitFn = vi.fn()
  		const { setFilter } = useKDatatableLogic({
  			dataProvider: provider,
  		}, emitFn as any)

  		const initialFilter: IDataFilter = { field: { name: 'Alice' }, operator: EDataFilterOperator.Equal, active: true }
  		setFilter(initialFilter, true)
  		await new Promise(r => setTimeout(r, 20))

  		expect(emitFn).toHaveBeenCalledWith('update:filter', initialFilter)

  		emitFn.mockClear()

  		// Setting the identical filter definition should NOT re-emit
  		setFilter({ ...initialFilter }, true)
  		await new Promise(r => setTimeout(r, 20))

  		expect(emitFn).not.toHaveBeenCalledWith('update:filter', expect.anything())
  	})
  })

  describe('KDatatable.logic branch coverage', () => {
  	it('getRowKey resolves custom idKey, id, _id, and index fallback', () => {
  		const dp = new CFlatClientDataProvider({ idKey: 'uid' })
  		const { getRowKey } = useKDatatableLogic({ dataProvider: dp })
  		expect(getRowKey({ uid: 'u1' }, 0)).toBe('u1')
  		expect(getRowKey({ id: 2 }, 1)).toBe(2)
  		expect(getRowKey({ _id: 'm3' }, 2)).toBe('m3')
  		expect(getRowKey({}, 7)).toBe(7)
  		expect(getRowKey(null, 8)).toBe(8)
  	})

  	it('overrides selectAllScope="page" to "dataset" when virtualScroll is true', async () => {
  		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
  		const dp = new CFlatClientDataProvider()
  		await dp.setData([{ id: 1 }, { id: 2 }])
  		const props = reactive({
  			dataProvider: dp,
  			virtualScroll: true,
  			selectAllScope: 'page' as 'page' | 'dataset'
  		})
  		const { selectAllScope } = useKDatatableLogic(props as any)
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
  			pageSize: 1
  		})
  		await dp.setData([
  			{ id: 1, name: 'Alice' },
  			{ id: 2, name: 'Bob' }
  		])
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
  		const { selectAll, setFilter } = useKDatatableLogic(props as any, emit as any)

  		props.currentPage = 2
  		props.pageSize = 2
  		props.sortList = [{ field: 'name', order: 'asc' as any }]
  		await nextTick()

  		selectAll.value = true
  		await nextTick()

  		await setFilter({ operator: EDataFilterOperator.Equal, field: { name: 'Alice' }, active: true })
  		await nextTick()
  		expect(selectAll.value).toBe(false)
  		expect(emit).toHaveBeenCalledWith('update:selectAll', false)
  	})
  })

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
})
