import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useKDatatableLogic } from './KDatatable.logic'

describe('useKDatatableLogic Unit Tests', () => {
	it('syncs selectAll state with selectedRows', async () => {
		const pageData = ref([{ id: 1, name: 'Row 1' }, { id: 2, name: 'Row 2' }])
		const selectedRows = ref<any[]>([])
		const selectAll = ref(false)

		const mockProvider = {
			pageData,
			selectedRows,
			selectAll,
		} as any

		useKDatatableLogic({ dataProvider: mockProvider })

		expect(selectedRows.value.length).toBe(0)

		// Toggle selectAll
		selectAll.value = true
		await new Promise(r => setTimeout(r, 10))
		expect(selectedRows.value.length).toBe(2)

		// Page change: new page items are not selected, selectAll must update to false
		pageData.value = [{ id: 3, name: 'Row 3' }, { id: 4, name: 'Row 4' }]
		await new Promise(r => setTimeout(r, 10))
		expect(selectAll.value).toBe(false)
		// Selected rows from previous page are preserved
		expect(selectedRows.value.map(r => r.id)).toEqual([1, 2])
	})

	it('getRowKey extracts id, custom idKey, or fallback index', () => {
		const mockProvider = {
			pageData: ref([]),
			selectedRows: ref([]),
			selectAll: ref(false),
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
		const { vi } = await import('vitest')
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
		expect(emitFn).toHaveBeenCalledWith('page-change', 2)
	})

	it('unchecking a single row when selectAll is true does not wipe out remaining selected rows', async () => {
		const row1 = { id: 1, name: 'Row 1' }
		const row2 = { id: 2, name: 'Row 2' }
		const row3 = { id: 3, name: 'Row 3' }
		const pageData = ref([row1, row2, row3])
		const selectedRows = ref<any[]>([])
		const selectAll = ref(false)

		const mockProvider = {
			pageData,
			selectedRows,
			selectAll,
		} as any

		useKDatatableLogic({ dataProvider: mockProvider })

		// Step 1: User checks selectAll
		selectAll.value = true
		await new Promise(r => setTimeout(r, 20))
		expect(selectAll.value).toBe(true)
		expect(selectedRows.value.length).toBe(3)

		// Step 2: User unchecks row 1 (simulating single row toggle)
		selectedRows.value = [row2, row3]
		await new Promise(r => setTimeout(r, 20))

		// selectAll should transition to false because not all rows are selected
		expect(selectAll.value).toBe(false)
		// Crucial assertion: row2 and row3 MUST remain selected!
		expect(selectedRows.value).toHaveLength(2)
		expect(selectedRows.value.map(r => r.id)).toEqual([2, 3])
	})
})
