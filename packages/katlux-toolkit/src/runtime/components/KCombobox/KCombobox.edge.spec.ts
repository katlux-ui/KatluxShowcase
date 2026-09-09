import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useKComboboxLogic } from './KCombobox.logic'
import { CFlatClientDataProvider } from '@katlux/providers'

describe('KCombobox Edge Cases & Boundary Conditions', () => {
	it('handles completely empty data provider gracefully without infinite loadMore', () => {
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData([])

		const emit = vi.fn()
		const { filteredOptions, canLoadMore, loadMore, loadingMore, initialLoading } = useKComboboxLogic(
			{ dataProvider: dp, labelField: 'label' },
			emit
		)

		expect(filteredOptions.value.length).toBe(0)
		expect(canLoadMore.value).toBe(false)
		expect(loadingMore.value).toBe(false)
		expect(initialLoading.value).toBe(false)

		// Invoking loadMore should be a no-op
		loadMore()
		expect(dp.currentPage.value).toBe(1)
	})

	it('handles unpaginated provider (pageSize <= 0) without triggering pagination', () => {
		const rows = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
		const dp = new CFlatClientDataProvider({ pageSize: 0 })
		dp.setData(rows)

		const emit = vi.fn()
		const { filteredOptions, canLoadMore, loadMore } = useKComboboxLogic(
			{ dataProvider: dp, labelField: 'name', valueField: 'id' },
			emit
		)

		expect(filteredOptions.value.length).toBe(50)
		expect(canLoadMore.value).toBe(false)

		loadMore()
		expect(dp.currentPage.value).toBe(1)
		expect(filteredOptions.value.length).toBe(50)
	})

	it('strictly adheres to dataprovider pageSize without component override', () => {
		const dp = new CFlatClientDataProvider({ pageSize: 8 })
		dp.setData(Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` })))

		const emit = vi.fn()
		const { filteredOptions } = useKComboboxLogic(
			{ dataProvider: dp, labelField: 'name' },
			emit
		)

		expect(dp.pageSize.value).toBe(8)
		expect(filteredOptions.value.length).toBe(8)
	})

	it('guards against concurrent loadMore calls while fetch is already in progress', () => {
		const dp = new CFlatClientDataProvider({ pageSize: 5 })
		dp.setData(Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` })))

		const emit = vi.fn()
		const { canLoadMore, loadMore, loading } = useKComboboxLogic(
			{ dataProvider: dp, labelField: 'name' },
			emit
		)

		// Artificially simulate loading state
		loading.value = true
		expect(canLoadMore.value).toBe(false)

		loadMore()
		// currentPage should remain at 1 because loadMore was guarded
		expect(dp.currentPage.value).toBe(1)
	})

	it('handles clearing search query properly resetting filter and page', async () => {
		const dp = new CFlatClientDataProvider({ pageSize: 5 })
		dp.setData([
			{ id: 1, name: 'Apple' },
			{ id: 2, name: 'Apricot' },
			{ id: 3, name: 'Banana' }
		])

		const emit = vi.fn()
		const { filteredOptions, searchtext } = useKComboboxLogic(
			{ dataProvider: dp, labelField: 'name', searchbox: true },
			emit
		)

		searchtext.value = 'ap'
		await new Promise(r => setTimeout(r, 350))
		expect(filteredOptions.value.length).toBe(2)

		// Clear search
		searchtext.value = ''
		await new Promise(r => setTimeout(r, 350))
		expect(filteredOptions.value.length).toBe(3)
		expect(dp.currentPage.value).toBe(1)
	})
})
