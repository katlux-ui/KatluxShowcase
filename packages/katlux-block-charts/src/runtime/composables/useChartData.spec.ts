import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { extractProviderItems, useChartData } from './useChartData'

describe('useChartData', () => {
	it('extracts all items from filteredData/allData without truncating to pageData (pageSize 10)', () => {
		const all500Items = Array.from({ length: 500 }, (_, i) => ({ id: i, val: i * 2 }))
		const page10Items = all500Items.slice(0, 10)

		const mockProvider: any = {
			allData: ref(all500Items),
			filteredData: ref(all500Items),
			pageData: ref(page10Items),
			pageSize: ref(10)
		}

		const items = extractProviderItems(mockProvider)
		expect(items.length).toBe(500)
		expect(items).toEqual(all500Items)
		// Crucial: mockProvider.pageSize must NOT be destructively mutated to -1!
		expect(mockProvider.pageSize.value).toBe(10)
	})

	it('useChartData reactivity tracks full dataset without overwriting provider pageSize', () => {
		const allItems = ref(Array.from({ length: 150 }, (_, i) => ({ id: i, score: i })))
		const pageItems = ref(allItems.value.slice(0, 10))
		const pageSize = ref(10)

		const mockProvider: any = {
			allData: allItems,
			filteredData: allItems,
			pageData: pageItems,
			pageSize
		}

		const { items } = useChartData(mockProvider)
		expect(items.value.length).toBe(150)
		expect(pageSize.value).toBe(10)
	})

	it('returns empty array when an active filter matches 0 items instead of falling back to allData', () => {
		const allItems = [{ id: 1, name: 'Apple' }, { id: 2, name: 'Banana' }]
		const mockProvider: any = {
			allData: ref(allItems),
			filteredData: ref([]),
			pageData: ref([]),
			filter: { search: 'NonExistent' }
		}

		const items = extractProviderItems(mockProvider)
		expect(items).toEqual([])
		expect(items.length).toBe(0)
	})
})
