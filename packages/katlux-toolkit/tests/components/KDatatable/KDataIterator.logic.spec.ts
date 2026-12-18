import { describe, it, expect, vi } from 'vitest'
import { reactive, nextTick } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useKDataIteratorLogic, normalizeIteratorColumns } from '#toolkit/components/KDatatable/KDataIterator.logic'

describe('useKDataIteratorLogic Edge Case Unit Tests', () => {
	it('syncs pageSize and currentPage props with dataProvider methods', async () => {
		const setPageSizeMock = vi.fn()
		const setCurrentPageMock = vi.fn()

		const mockProvider = {
			pageData: [],
			selectedRows: [],
			selectAll: false,
			pageSize: 10,
			currentPage: 1,
			setPageSize: setPageSizeMock,
			setCurrentPage: setCurrentPageMock,
		} as any

		const props = reactive({
			dataProvider: mockProvider,
			pageSize: 10,
			currentPage: 1,
		})

		useKDataIteratorLogic(props)

		props.pageSize = 25
		props.currentPage = 3

		// Wait for watchers
		await new Promise(r => setTimeout(r, 20))

		expect(setPageSizeMock).toHaveBeenCalledWith(25)
		expect(setCurrentPageMock).toHaveBeenCalledWith(3)
	})

	it('manages row selection and selectAll toggle with real data provider as a boolean flag', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 5 })
		provider.setData([
			{ id: 1, name: 'Item 1' },
			{ id: 2, name: 'Item 2' },
			{ id: 3, name: 'Item 3' }
		])

		const props = reactive({
			dataProvider: provider,
			pageSize: 5,
			currentPage: 1
		})

		const { selectedRows, selectAll, setSelectAll } = useKDataIteratorLogic(props as any)

		expect(selectedRows.value.length).toBe(0)
		expect(selectAll.value).toBe(false)

		// Toggle selectAll to true
		setSelectAll(true)
		await nextTick()

		expect(selectAll.value).toBe(true)
		expect(selectedRows.value.length).toBe(0)

		// Toggle selectAll to false
		setSelectAll(false)
		await nextTick()

		expect(selectAll.value).toBe(false)
		expect(selectedRows.value.length).toBe(0)
	})

	it('emits two-way update events when page or pageSize changes', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 2 })
		provider.setData([
			{ id: 1, name: 'Item 1' },
			{ id: 2, name: 'Item 2' },
			{ id: 3, name: 'Item 3' }
		])

		const emitFn = vi.fn()
		const { setCurrentPage, setPageSize } = useKDataIteratorLogic({
			dataProvider: provider,
			currentPage: 1,
			pageSize: 2
		}, emitFn as any)

		setCurrentPage(2)
		await new Promise(r => setTimeout(r, 10))
		expect(emitFn).toHaveBeenCalledWith('update:currentPage', 2)
		expect(emitFn).not.toHaveBeenCalledWith('update:page', expect.anything())
		expect(emitFn).not.toHaveBeenCalledWith('page-change', expect.anything())

		setPageSize(4)
		await new Promise(r => setTimeout(r, 10))
		expect(emitFn).toHaveBeenCalledWith('update:pageSize', 4)
		expect(emitFn).not.toHaveBeenCalledWith('update:itemsPerPage', expect.anything())
	})

	it('normalizes positive and invalid/boundary column values', () => {
		expect(normalizeIteratorColumns(3)).toBe(3)
		expect(normalizeIteratorColumns('4')).toBe(4)
		expect(normalizeIteratorColumns(2.9)).toBe(2)
		// Boundary / negative / non-numeric inputs fall back to default (3)
		expect(normalizeIteratorColumns(0)).toBe(3)
		expect(normalizeIteratorColumns(-5)).toBe(3)
		expect(normalizeIteratorColumns('invalid')).toBe(3)
		expect(normalizeIteratorColumns(undefined, 2)).toBe(2)
	})

	it('manages layout and columns state with two-way emissions and prop syncing', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 5 })
		provider.setData([{ id: 1, name: 'Item 1' }])
		const emitFn = vi.fn()

		const props = reactive({
			dataProvider: provider,
			layout: 'list' as 'list' | 'grid',
			columns: 3 as number | string
		})

		const { activeLayout, activeColumns, setLayout, setColumns } = useKDataIteratorLogic(props as any, emitFn as any)

		expect(activeLayout.value).toBe('list')
		expect(activeColumns.value).toBe(3)

		setLayout('grid')
		expect(activeLayout.value).toBe('grid')
		expect(emitFn).toHaveBeenCalledWith('update:layout', 'grid')

		setColumns('4')
		expect(activeColumns.value).toBe(4)
		expect(emitFn).toHaveBeenCalledWith('update:columns', 4)

		// Boundary invalid column falls back to 3
		setColumns(-1)
		expect(activeColumns.value).toBe(3)
		expect(emitFn).toHaveBeenCalledWith('update:columns', 3)

		// External prop updates sync internal refs
		props.layout = 'list'
		props.columns = 2
		await nextTick()
		expect(activeColumns.value).toBe(2)

		props.layout = 'grid'
		await nextTick()
		expect(activeLayout.value).toBe('grid')

		props.layout = 'list'
		await nextTick()
		expect(activeLayout.value).toBe('list')
	})

	it('respects initial page and itemsPerPage on mount and emits update:selectedRows once per change', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 10 })
		provider.setData(Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` })))
		const emitFn = vi.fn()

		const { currentPage, pageSize, setSelectedRows, handleSelectAll } = useKDataIteratorLogic({
			dataProvider: provider,
			page: 3,
			itemsPerPage: 5,
			selectAllScope: 'dataset'
		} as any, emitFn as any)

		expect(pageSize.value).toBe(5)
		expect(currentPage.value).toBe(3)

		setSelectedRows([{ id: 1, name: 'Item 1' }])
		await nextTick()
		const rowCalls = emitFn.mock.calls.filter(([event]) => event === 'update:selectedRows')
		expect(rowCalls).toHaveLength(1)

		emitFn.mockClear()
		handleSelectAll()
		await nextTick()
		const selectAllRowCalls = emitFn.mock.calls.filter(([event]) => event === 'update:selectedRows')
		expect(selectAllRowCalls).toHaveLength(1)
	})

	it('derives virtual currentPage for list/grid layouts and seeks via setCurrentPage / :currentPage without mutating dp.currentPage or invalidating cache', async () => {
		const rows = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, name: `Card ${i + 1}` }))
		const dp = new CFlatClientDataProvider({ pageSize: 12 })
		await dp.setData(rows)

		const emit = vi.fn()
		const props = reactive({
			dataProvider: dp,
			virtualScroll: true,
			itemHeight: 60,
			gap: 10,
			viewportHeight: 350,
			buffer: 2,
			layout: 'grid' as 'list' | 'grid',
			columns: 3,
			currentPage: 1
		})

		const logic = useKDataIteratorLogic(props as any, emit as any)
		await nextTick()

		expect(logic.currentPage.value).toBe(1)
		expect(dp.currentPage).toBe(1)
		const initialCachedItem1 = logic.deliveredRowsCache.value.get(1)
		expect(initialCachedItem1).toBeDefined()

		// Grid with 3 columns, pitch = 70px, pageSize = 12 (4 grid rows per page -> 280px per page)
		// Scrolling to 280px lands on row 4 (index 12) -> derived page 2
		logic.onScroll({ target: { scrollTop: 280, clientHeight: 350, scrollHeight: 1400 } } as any)
		await nextTick()
		expect(logic.currentPage.value).toBe(2)
		expect(emit).not.toHaveBeenCalledWith('update:currentPage', expect.anything())
		expect(dp.currentPage).toBe(1)

		emit.mockClear()

		// Command seek via setCurrentPage(4) -> index 36 (row 12), scrollTop = 840
		logic.setCurrentPage(4)
		await nextTick()
		expect(logic.currentPage.value).toBe(4)
		expect(emit).toHaveBeenCalledWith('update:currentPage', 4)
		expect(dp.currentPage).toBe(1)
		expect(logic.displayRows.value.some((r: any) => r.id === 37)).toBe(true)
		expect(logic.deliveredRowsCache.value.get(1)).toBe(initialCachedItem1)

		emit.mockClear()

		// Silent external :currentPage prop seek
		props.currentPage = 3
		await nextTick()
		expect(logic.currentPage.value).toBe(3)
		expect(dp.currentPage).toBe(1)
		expect(emit).not.toHaveBeenCalledWith('update:currentPage', expect.anything())
	})

	it('syncs external selectedRows, selectAll, unselectedRows silently and overrides selectAllScope="page" in virtualScroll mode', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const dp = new CFlatClientDataProvider({ pageSize: 5 })
		await dp.setData([{ id: 1, name: 'A' }, { id: 2, name: 'B' }])

		const emit = vi.fn()
		const props = reactive({
			dataProvider: dp,
			virtualScroll: true,
			selectAllScope: 'page' as 'page' | 'dataset',
			selectedRows: [] as any[],
			selectAll: false,
			unselectedRows: [] as any[]
		})

		const logic = useKDataIteratorLogic(props as any, emit as any)
		expect(warnSpy).toHaveBeenCalledWith(
			expect.stringContaining('virtualScroll is enabled with selectAllScope="page"')
		)
		expect(logic.selectAllScope.value).toBe('dataset')

		props.selectAll = true
		props.selectedRows = [{ id: 1, name: 'A' }]
		props.unselectedRows = [{ id: 2, name: 'B' }]
		await nextTick()

		expect(logic.selectAll.value).toBe(true)
		expect(logic.selectedRows.value).toEqual([{ id: 1, name: 'A' }])
		expect(logic.unselectedRows.value).toEqual([{ id: 2, name: 'B' }])
		expect(emit).not.toHaveBeenCalled()
		warnSpy.mockRestore()
	})
})

