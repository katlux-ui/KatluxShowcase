import { describe, it, expect, vi } from 'vitest'
import { ADataProvider, setGlobalDataProviderConfig, getGlobalDataProviderConfig } from '../../services/DataProvider/ADataProvider'

class TestDataProvider extends ADataProvider<any> {
	async loadPageData() {}
	async refresh() {}
	async refreshData() {}
}

describe('ADataProvider branch coverage', () => {
	it('covers global config, locale, pagination, sort, filter, and batchUpdates', () => {
		const prev = getGlobalDataProviderConfig()
		setGlobalDataProviderConfig({ locale: 'tr-TR' })
		expect(getGlobalDataProviderConfig().locale).toBe('tr-TR')
		setGlobalDataProviderConfig(prev)

		const dp = new TestDataProvider({ pageSize: 10, currentPage: 2 })
		expect(dp.pageSize).toBe(10)
		expect(dp.currentPage).toBe(2)

		dp.locale = 'en-US'
		expect(dp.locale).toBe('en-US')
		dp.locale = undefined

		dp.setPageSize(25)
		expect(dp.pageSize).toBe(25)
		dp.setCurrentPage(3)
		expect(dp.currentPage).toBe(3)

		dp.setFilter({ field: { name: 'Alice' }, operator: 'eq' as any, active: true })
		expect(dp.filter).toBeTruthy()
		dp.setFilter(null)
		expect(dp.filter).toBeNull()

		dp.setSortList([{ field: 'name', direction: 'asc' }])
		expect(dp.sortList).toHaveLength(1)

		const spy = vi.fn()
		dp.batchUpdates(() => {
			spy()
		})
		expect(spy).toHaveBeenCalledTimes(1)
	})
})
