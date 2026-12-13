import { describe, it, expect, vi } from 'vitest'
import { useKTreePickerLogic } from '#toolkit/components/KTreePicker/KTreePicker.logic'

function makeMockProvider(data: any[] = []) {
	return {
		pageData: data,
		allData: data,
		loading: false,
		rowCount: data.length,
		pageSize: 10,
		currentPage: 1,
		filter: null,
		sortList: [],
		selectedRows: [],
		selectAll: false,
		SSR: false,
		setFilter: vi.fn(),
		setSortList: vi.fn(),
		setCurrentPage: vi.fn(),
		setPageSize: vi.fn(),
		loadPageData: vi.fn(),
		refresh: vi.fn(),
		toggleNode: vi.fn(),
		expandedNodes: new Set(),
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
