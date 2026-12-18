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
  		const { selectAllScope, unselectedRows, setUnselectedRows } = useKDatatableLogic({
  			dataProvider: provider,
  			selectAllScope: 'dataset',
  		}, emitFn as any)

  		expect(selectAllScope.value).toBe('dataset')
  		expect(unselectedRows.value).toEqual([])

  		setUnselectedRows([{ id: 1, name: 'A' }])
  		await nextTick()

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
  		const { selectAll, selectedRows, handleSelectAll, setSelectAllScope } = useKDatatableLogic(
  			{ dataProvider: dp, selectAllScope: 'page' },
  			emit as any
  		)
  		dp.setData([
  			{ id: 1, name: 'A' },
  			{ id: 2, name: 'B' }
  		])
  		await dp.loadPageData()
  		await nextTick()

  		handleSelectAll()
  		await nextTick()
  		expect(selectedRows.value).toHaveLength(2)
  		expect(emit).toHaveBeenCalledWith('update:selectedRows', expect.arrayContaining([
  			expect.objectContaining({ id: 1 }),
  			expect.objectContaining({ id: 2 })
  		]))

  		handleSelectAll()
  		await nextTick()
  		expect(selectedRows.value).toHaveLength(0)

  		setSelectAllScope('dataset')
  		await nextTick()
  		handleSelectAll()
  		await nextTick()
  		expect(selectAll.value).toBe(true)
  		expect(selectedRows.value).toEqual([])
  	})

  	it('syncs external props silently to provider and resets selectAll on filter change', async () => {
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
  		const { currentPage, selectAll, setSelectAll, setFilter } = useKDatatableLogic(props as any, emit as any)

  		props.currentPage = 2
  		await nextTick()
  		expect(currentPage.value).toBe(2)

  		props.pageSize = 2
  		props.sortList = [{ field: 'name', order: 'asc' as any }]
  		await nextTick()

  		expect(emit).not.toHaveBeenCalledWith('update:currentPage', 2)
  		expect(emit).not.toHaveBeenCalledWith('update:pageSize', 2)

  		setSelectAll(true)
  		await nextTick()
  		expect(selectAll.value).toBe(true)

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

  		logic.setSelectAll(true)
  		await nextTick()
  		expect(emit).toHaveBeenCalledWith('update:selectAll', true)

  		logic.setSelectAll(false)
  		await nextTick()
  		expect(emit).toHaveBeenCalledWith('update:selectAll', false)
  	})

  	it('handles dataset-scoped selectAll toggle and resets on filter change', async () => {
  		const dp = new CFlatClientDataProvider()
  		await dp.setData([{ id: 1 }, { id: 2 }])
  		await dp.loadPageData()
  		const emit = vi.fn()
  		const logic = useKDatatableLogic({ dataProvider: dp, selectAllScope: 'dataset' }, emit)

  		logic.handleSelectAll()
  		await nextTick()
  		expect(logic.selectAll.value).toBe(true)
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
  		logic.setSelectAllScope('dataset')
  		await nextTick()
  		expect(emit).toHaveBeenCalledWith('update:selectAllScope', 'dataset')
  	})

  	it('derives currentPage from active virtual window and seeks via setCurrentPage / :currentPage without mutating dp.currentPage', async () => {
  		const rows = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
  		const dp = new CFlatClientDataProvider({ pageSize: 10 })
  		await dp.setData(rows)

  		const emit = vi.fn()
  		const props = reactive({
  			dataProvider: dp,
  			virtualScroll: true,
  			itemHeight: 40,
  			viewportHeight: 400,
  			buffer: 2,
  			currentPage: 1
  		})

  		const logic = useKDatatableLogic(props as any, emit as any)
  		await nextTick()

  		expect(logic.currentPage.value).toBe(1)
  		expect(dp.currentPage).toBe(1)

  		const initialCachedRow1 = logic.deliveredRowsCache.value.get(1)
  		expect(initialCachedRow1).toBeDefined()

  		// Scroll to row 10 (scrollTop = 400) -> page 2 derived without emitting update:currentPage or mutating dp.currentPage
  		logic.onScroll({ target: { scrollTop: 400, clientHeight: 400, scrollHeight: 2000 } } as any)
  		await nextTick()
  		expect(logic.currentPage.value).toBe(2)
  		expect(emit).not.toHaveBeenCalledWith('update:currentPage', expect.anything())
  		expect(dp.currentPage).toBe(1)

  		emit.mockClear()

  		// Seek via command setCurrentPage(4) -> row index 30, scrollTop = 1200, dp.currentPage untouched
  		logic.setCurrentPage(4)
  		await nextTick()
  		expect(logic.currentPage.value).toBe(4)
  		expect(emit).toHaveBeenCalledWith('update:currentPage', 4)
  		expect(dp.currentPage).toBe(1)
  		expect(logic.displayRows.value.some((r: any) => r.id === 31)).toBe(true)
  		expect(logic.deliveredRowsCache.value.get(1)).toBe(initialCachedRow1)

  		emit.mockClear()

  		// Silent external prop sync :currentPage -> seeks without emitting update:currentPage or mutating dp.currentPage
  		props.currentPage = 3
  		await nextTick()
  		expect(logic.currentPage.value).toBe(3)
  		expect(dp.currentPage).toBe(1)
  		expect(emit).not.toHaveBeenCalledWith('update:currentPage', expect.anything())
  	})

  	it('syncs external selectedRows/selectAll/unselectedRows silently without re-emitting', async () => {
  		const dp = new CFlatClientDataProvider({ pageSize: 5 })
  		await dp.setData([{ id: 1, name: 'A' }, { id: 2, name: 'B' }])

  		const emit = vi.fn()
  		const props = reactive({
  			dataProvider: dp,
  			selectedRows: [] as any[],
  			selectAll: false,
  			unselectedRows: [] as any[],
  			selectAllScope: 'dataset' as 'page' | 'dataset'
  		})
  		const logic = useKDatatableLogic(props as any, emit as any)
  		await nextTick()

  		props.selectAll = true
  		props.selectedRows = [{ id: 1, name: 'A' }]
  		props.unselectedRows = [{ id: 2, name: 'B' }]
  		await nextTick()

  		expect(logic.selectAll.value).toBe(true)
  		expect(logic.selectedRows.value).toEqual([{ id: 1, name: 'A' }])
  		expect(logic.unselectedRows.value).toEqual([{ id: 2, name: 'B' }])
  		expect(emit).not.toHaveBeenCalled()
  	})
  })
})
