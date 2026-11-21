import { describe, it, expect, vi } from 'vitest'
import { reactive, ref, nextTick } from 'vue'
import { useKDatatableLogic } from '../../packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.logic'
import { useKDataIteratorLogic } from '../../packages/katlux-toolkit/src/runtime/components/KDatatable/KDataIterator.logic'
import { useKPaginationLogic } from '../../packages/katlux-toolkit/src/runtime/components/KPagination/KPagination.logic'
import { useKComboboxLogic } from '../../packages/katlux-toolkit/src/runtime/components/KCombobox/KCombobox.logic'
import { useKTreeViewLogic } from '../../packages/katlux-toolkit/src/runtime/components/KTreeView/KTreeView.logic'
import { useKTreeLogic } from '../../packages/katlux-toolkit/src/runtime/components/KTree/KTree.logic'

function createMockProvider(opts: {
	idKey?: string
	rows: any[]
	rowCount?: number
	pageSize?: number
	currentPage?: number
	expandedNodes?: Set<string | number>
}) {
	return {
		idKey: opts.idKey ?? 'id',
		pageData: ref(opts.rows),
		allData: ref(opts.rows),
		rowCount: ref(opts.rowCount ?? opts.rows.length),
		pageSize: ref(opts.pageSize ?? 10),
		currentPage: ref(opts.currentPage ?? 1),
		loading: ref(false),
		initialLoad: ref(false),
		sortList: ref([]),
		filter: ref(null),
		expandedNodes: ref(opts.expandedNodes ?? new Set<string | number>()),
		setCurrentPage: vi.fn(),
		setPageSize: vi.fn(),
		setSortList: vi.fn(),
		setFilter: vi.fn(),
		setExpandedNodes: vi.fn(),
	}
}

describe('BUG-109: Component logic composables react to props.dataProvider swaps', () => {
	it('KDatatable updates pageRows and idKey when dataProvider is swapped', async () => {
		const dp1 = createMockProvider({ idKey: 'id', rows: [{ id: 'a1', name: 'Row A' }] })
		const dp2 = createMockProvider({ idKey: 'uid', rows: [{ uid: 'b1', name: 'Row B' }] })
		const props = reactive<any>({ dataProvider: dp1 })

		const logic = useKDatatableLogic(props)
		expect(logic.pageData.value).toEqual([{ id: 'a1', name: 'Row A' }])
		expect(logic.getRowKey({ id: 'a1', uid: 'x' }, 0)).toBe('a1')

		props.dataProvider = dp2
		await nextTick()

		expect(logic.pageData.value).toEqual([{ uid: 'b1', name: 'Row B' }])
		expect(logic.getRowKey({ id: 'a1', uid: 'b1' }, 0)).toBe('b1')
	})

	it('KDataIterator updates pageRows and idKey when dataProvider is swapped', async () => {
		const dp1 = createMockProvider({ idKey: 'id', rows: [{ id: 'i1' }] })
		const dp2 = createMockProvider({ idKey: 'code', rows: [{ code: 'c2' }] })
		const props = reactive<any>({ dataProvider: dp1 })

		const logic = useKDataIteratorLogic(props)
		expect(logic.pageData.value).toEqual([{ id: 'i1' }])

		props.dataProvider = dp2
		await nextTick()

		expect(logic.pageData.value).toEqual([{ code: 'c2' }])
	})

	it('KPagination targets the new dataProvider for totalPages and pageClicked', async () => {
		const dp1 = createMockProvider({ rows: [], rowCount: 20, pageSize: 10, currentPage: 1 })
		const dp2 = createMockProvider({ rows: [], rowCount: 50, pageSize: 10, currentPage: 1 })
		const props = reactive<any>({ dataProvider: dp1 })

		const logic = useKPaginationLogic(props)
		expect(logic.totalPages.value).toBe(2)

		props.dataProvider = dp2
		await nextTick()

		expect(logic.totalPages.value).toBe(5)
		logic.pageClicked(3)
		expect(dp1.setCurrentPage).not.toHaveBeenCalled()
		expect(dp2.setCurrentPage).toHaveBeenCalledWith(3)
	})

	it('KCombobox resets loadedOptions and re-resolves selectedItems on dataProvider swap', async () => {
		const dp1 = createMockProvider({
			rows: [{ value: '1', label: 'One' }],
			pageSize: 10,
		})
		const dp2 = createMockProvider({
			rows: [{ value: '2', label: 'Two' }],
			pageSize: 10,
		})
		const props = reactive<any>({
			dataProvider: dp1,
			valueField: 'value',
			labelField: 'label',
			modelValue: '2',
		})

		const emit = vi.fn()
		const logic = useKComboboxLogic(props, emit)
		expect(logic.filteredOptions.value).toEqual([{ value: '1', label: 'One' }])
		expect(logic.selectedItems.value).toBeNull()

		props.dataProvider = dp2
		await nextTick()

		expect(logic.filteredOptions.value).toEqual([{ value: '2', label: 'Two' }])
		expect(logic.selectedItems.value).toEqual([{ value: '2', label: 'Two' }])
	})

	it('KTreeView updates visibleRows and expandedNodes on dataProvider swap', async () => {
		const dp1 = createMockProvider({
			rows: [{ id: 1, name: 'Node 1' }],
			expandedNodes: new Set([1]),
		})
		const dp2 = createMockProvider({
			rows: [{ id: 2, name: 'Node 2' }],
			expandedNodes: new Set([2]),
		})
		const props = reactive<any>({ dataProvider: dp1 })

		const logic = useKTreeViewLogic(props)
		expect(logic.visibleRows.value).toEqual([{ id: 1, name: 'Node 1' }])
		expect(logic.expandedNodes.value.has(1)).toBe(true)

		props.dataProvider = dp2
		await nextTick()

		expect(logic.visibleRows.value).toEqual([{ id: 2, name: 'Node 2' }])
		expect(logic.expandedNodes.value.has(2)).toBe(true)
		expect(logic.expandedNodes.value.has(1)).toBe(false)
	})

	it('KTree re-syncs expandedNodes and searchtext filter on dataProvider swap', async () => {
		const dp1 = createMockProvider({
			rows: [{ id: 1, name: 'Alpha' }],
			expandedNodes: new Set([1]),
		})
		const dp2 = createMockProvider({
			rows: [{ id: 2, name: 'Beta' }],
			expandedNodes: new Set([2]),
		})
		const props = reactive<any>({
			dataProvider: dp1,
			searchtext: 'Beta',
			labelField: 'name',
		})

		const logic = useKTreeLogic(props)
		expect(logic.expandedNodes.value.has(1)).toBe(true)
		expect(dp1.setFilter).toHaveBeenCalled()

		props.dataProvider = dp2
		await nextTick()

		expect(logic.visibleRows.value).toEqual([{ id: 2, name: 'Beta' }])
		expect(logic.expandedNodes.value.has(2)).toBe(true)
		expect(logic.expandedNodes.value.has(1)).toBe(false)
		expect(dp2.setFilter).toHaveBeenCalledWith(
			expect.objectContaining({ field: { name: 'Beta' }, active: true }),
			true
		)
	})
})
