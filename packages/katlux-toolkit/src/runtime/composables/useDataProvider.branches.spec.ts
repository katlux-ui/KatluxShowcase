import { describe, it, expect, vi } from 'vitest'
import { ref, nextTick } from 'vue'
import { EDataFilterOperator } from '@katlux/providers'
import { useDataProvider } from './useDataProvider'

describe('useDataProvider branch coverage', () => {
	it('handles null/undefined provider and all no-op guards', async () => {
		const dp = useDataProvider(null)
		expect(dp.rawProvider).toBeNull()
		expect(dp.pageData.value).toEqual([])
		expect(dp.rowCount.value).toBe(0)
		dp.setCurrentPage(2)
		dp.setPageSize(20)
		dp.setFilter({ field: { a: 1 }, operator: EDataFilterOperator.Equal, active: true })
		dp.setSortList([{ field: 'a', direction: 'asc' }])
		await dp.refresh()
		dp.loadPageData()
		expect(dp.getState().currentPage).toBe(1)
		dp.setState({ currentPage: 3 })
	})

	it('handles plain object provider without methods (property-based fallback) and ref-wrapped fields', async () => {
		const plainProvider: any = {
			pageData: ref([{ id: 1, __hidden: true, name: 'A' }]),
			rowCount: ref(1),
			currentPage: ref(1),
			pageSize: ref(10),
			loading: ref(false),
			initialLoad: ref(true),
			error: ref(null),
			filter: ref(null),
			sortList: ref([]),
			loadPageData: vi.fn()
		}

		const dp = useDataProvider(plainProvider)
		expect(dp.fields.value).toEqual(['id', 'name'])

		dp.setCurrentPage(2)
		expect(plainProvider.currentPage.value).toBe(2)

		dp.setPageSize(25)
		expect(plainProvider.pageSize.value).toBe(25)

		const nameFilter = { field: { name: 'A' }, operator: EDataFilterOperator.Equal, active: true }
		dp.setFilter(nameFilter)
		expect(plainProvider.filter.value).toEqual(nameFilter)

		dp.setSortList([{ field: 'name', direction: 'desc' }])
		expect(plainProvider.sortList.value).toEqual([{ field: 'name', direction: 'desc' }])

		await dp.refresh(true)
		expect(plainProvider.loadPageData).toHaveBeenCalledWith({ disableCache: true })

		dp.loadPageData({ disableCache: false })
		expect(plainProvider.loadPageData).toHaveBeenCalledWith({ disableCache: false })

		dp.setState({ currentPage: 4, pageSize: 50, filter: null, sortList: [] })
		expect(plainProvider.currentPage.value).toBe(4)
		expect(plainProvider.pageSize.value).toBe(50)
	})

	it('handles dynamic provider swaps via Ref and bidirectional external options sync', async () => {
		const makePlain = (page: number) => ({
			pageData: [{ id: page }],
			rowCount: 10,
			currentPage: page,
			pageSize: 10,
			filter: null,
			sortList: [],
			subscribe: vi.fn(() => () => {})
		})

		const providerRef = ref<any>(makePlain(1))
		const extPage = ref(2)
		const extSize = ref(20)
		const extFilter = ref<any>({ field: 'id', operator: 'eq', value: 1 })
		const extSort = ref<any[]>([{ field: 'id', direction: 'asc' }])

		const dp = useDataProvider(providerRef, {
			currentPage: extPage,
			pageSize: extSize,
			filter: extFilter,
			sortList: extSort
		})

		expect(providerRef.value.currentPage).toBe(1)
		expect(providerRef.value.pageSize).toBe(10)

		extPage.value = 3
		extSize.value = 30
		extFilter.value = { field: 'id', operator: 'eq', value: 2 }
		extSort.value = [{ field: 'id', direction: 'desc' }]
		await nextTick()

		expect(providerRef.value.currentPage).toBe(3)
		expect(providerRef.value.pageSize).toBe(30)

		providerRef.value = makePlain(5)
		await nextTick()
		expect(dp.rawProvider.currentPage).toBe(5)
	})
})
