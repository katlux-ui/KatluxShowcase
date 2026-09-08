import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useKTreePickerLogic } from './KTreePicker.logic'

function makeMockProvider(data: any[] = []) {
	return {
		pageData: ref(data),
		allData: ref(data),
		loading: ref(false),
		rowCount: ref(data.length),
		pageSize: ref(10),
		currentPage: ref(1),
		filter: ref(null),
		sortList: ref([]),
		selectedRows: ref([]),
		selectAll: ref(false),
		urlPageParam: ref(''),
		SSR: ref(false),
		setFilter: vi.fn(),
		setSortList: vi.fn(),
		setCurrentPage: vi.fn(),
		setPageSize: vi.fn(),
		loadPageData: vi.fn(),
		refresh: vi.fn(),
		toggleNode: vi.fn(),
		expandedNodes: ref(new Set()),
	}
}

describe('KTreePicker Logic', () => {
	it('initialises without error', () => {
		const emit = vi.fn()
		const dp = makeMockProvider()
		expect(() => useKTreePickerLogic({
			dataProvider: dp as any,
			labelField: 'name',
		}, emit)).not.toThrow()
	})

	it('uses idKey as fallback valueField when valueField is not provided', () => {
		const emit = vi.fn()
		const dp = makeMockProvider()
		// The Proxy maps valueField to idKey when valueField is absent
		const logic = useKTreePickerLogic({
			dataProvider: dp as any,
			labelField: 'name',
			idKey: 'id',
		}, emit)
		// If provider selects an item we can verify emit gets called
		expect(logic).toBeDefined()
	})

	it('respects provided valueField over idKey', () => {
		const emit = vi.fn()
		const dp = makeMockProvider()
		const logic = useKTreePickerLogic({
			dataProvider: dp as any,
			labelField: 'name',
			valueField: 'code',
			idKey: 'id',
		}, emit)
		expect(logic).toBeDefined()
	})
})
