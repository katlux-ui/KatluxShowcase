import { describe, it, expect, vi } from 'vitest'
import { reactive, ref, nextTick } from 'vue'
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

		const { selectedRows, selectAll } = useKDataIteratorLogic(props as any)

		expect(selectedRows.value.length).toBe(0)
		expect(selectAll.value).toBe(false)

		// Toggle selectAll to true
		selectAll.value = true
		await nextTick()

		expect(selectAll.value).toBe(true)
		expect(selectedRows.value.length).toBe(0)

		// Toggle selectAll to false
		selectAll.value = false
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

		const { currentPage, pageSize, selectAll, selectedRows } = useKDataIteratorLogic({
			dataProvider: provider,
			page: 3,
			itemsPerPage: 5,
		} as any, emitFn as any)

		expect(pageSize.value).toBe(5)
		expect(currentPage.value).toBe(3)

		selectedRows.value = [{ id: 1, name: 'Item 1' }]
		await nextTick()
		const rowCalls = emitFn.mock.calls.filter(([event]) => event === 'update:selectedRows')
		expect(rowCalls).toHaveLength(1)

		emitFn.mockClear()
		selectAll.value = true
		await nextTick()
		const selectAllRowCalls = emitFn.mock.calls.filter(([event]) => event === 'update:selectedRows')
		expect(selectAllRowCalls).toHaveLength(1)
	})
})

