import { describe, it, expect } from 'vitest'
import { CFlatClientDataProvider } from './CFlatClientDataProvider'

describe('Large Dataset Performance & Call Stack Protection (1,000,000 Records)', () => {
	it('CFlatClientDataProvider ingests 1,000,000 records without call stack errors and paginates in O(1)', () => {
		const provider = new CFlatClientDataProvider({ pageSize: 20 })
		const million = Array.from({ length: 1_000_000 }, (_, i) => ({ id: i + 1, title: `Task #${i + 1}` }))

		const t0 = performance.now()
		expect(() => {
			provider.setData(million)
		}).not.toThrow()
		const ingestDuration = performance.now() - t0

		// Ingestion should be instantaneous (sub-50ms reference assignment)
		expect(ingestDuration).toBeLessThan(150)
		expect(provider.rowCount).toBe(1_000_000)
		expect(provider.pageData.length).toBe(20)
		expect(provider.pageData[0]).toEqual({ id: 1, title: 'Task #1' })
		expect(provider.pageData[19]).toEqual({ id: 20, title: 'Task #20' })
		expect(provider.allData.length).toBe(1_000_000)

		// Navigate deep into the dataset (Page 50,000)
		const t1 = performance.now()
		provider.setCurrentPage(50_000)
		const navDuration = performance.now() - t1

		expect(navDuration).toBeLessThan(20)
		expect(provider.currentPage).toBe(50_000)
		expect(provider.pageData.length).toBe(20)
		expect(provider.pageData[0]).toEqual({ id: 999_981, title: 'Task #999981' })
		expect(provider.pageData[19]).toEqual({ id: 1_000_000, title: 'Task #1000000' })
	})
})
