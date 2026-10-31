import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import type { IDataFilter } from '@katlux/providers'
import { useKDatatableLogic } from './KDatatable.logic'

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
			pageData: ref([]),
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

	it('emits update:filter and filter-change only when filter value actually changes', async () => {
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

