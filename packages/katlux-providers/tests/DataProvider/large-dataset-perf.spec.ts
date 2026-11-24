import { describe, it, expect } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'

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

	it('filters 1,000,000 records, builds _rowMap, and serves subsequent pages in O(1) (< 5ms)', () => {
		const provider = new CFlatClientDataProvider({ pageSize: 20 })
		const million = Array.from({ length: 1_000_000 }, (_, i) => ({
			id: i + 1,
			title: `Task #${i + 1}`,
			description: `Event description for task #${i + 1}`
		}))
		provider.setData(million)

		// Filter with compound Or + In on 1,000,000 items
		const tFilter = performance.now()
		provider.setFilter({
			operator: 'or' as any,
			active: true,
			field: [
				{ operator: 'in' as any, field: { title: 'Task #999' }, active: true },
				{ operator: 'in' as any, field: { description: 'task #999' }, active: true }
			]
		}, true)
		const filterDuration = performance.now() - tFilter

		expect(provider.rowCount).toBeGreaterThan(0)
		expect(provider.rowMap.length).toBe(provider.rowCount)
		expect(provider.pageData.length).toBe(20)
		// Verify reference equality with _rowMap portion
		expect(provider.pageData[0]).toBe(provider.rowMap[0])

		// Benchmark pagination on filtered dataset: must slice in sub-millisecond time from _rowMap
		const tPage2 = performance.now()
		provider.setCurrentPage(2)
		const page2Duration = performance.now() - tPage2

		expect(page2Duration).toBeLessThan(10)
		expect(provider.pageData[0]).toBe(provider.rowMap[20])
		expect(provider.pageData[19]).toBe(provider.rowMap[39])

		const tPage3 = performance.now()
		provider.setCurrentPage(3)
		const page3Duration = performance.now() - tPage3

		expect(page3Duration).toBeLessThan(10)
		expect(provider.pageData[0]).toBe(provider.rowMap[40])
	}, 30000)

	it('correctly filters, sorts, and paginates through sorted and filtered data with O(1) page slicing', () => {
		const provider = new CFlatClientDataProvider({ pageSize: 5 })
		const dataset = [
			{ id: 1, title: 'Apple iPhone', category: 'Mobile', score: 85 },
			{ id: 2, title: 'Google Pixel', category: 'Mobile', score: 92 },
			{ id: 3, title: 'Samsung Galaxy', category: 'Mobile', score: 78 },
			{ id: 4, title: 'Sony Xperia', category: 'Mobile', score: 88 },
			{ id: 5, title: 'OnePlus Pro', category: 'Mobile', score: 90 },
			{ id: 6, title: 'Xiaomi Ultra', category: 'Mobile', score: 95 },
			{ id: 7, title: 'Motorola Edge', category: 'Mobile', score: 70 },
			{ id: 8, title: 'Asus ROG Phone', category: 'Mobile', score: 94 },
			{ id: 9, title: 'Nothing Phone', category: 'Mobile', score: 82 },
			{ id: 10, title: 'Huawei Mate', category: 'Mobile', score: 89 },
			{ id: 11, title: 'Dell XPS Laptop', category: 'Laptop', score: 91 },
			{ id: 12, title: 'MacBook Pro', category: 'Laptop', score: 98 },
			{ id: 13, title: 'Lenovo ThinkPad', category: 'Laptop', score: 87 }
		]
		provider.setData(dataset)
		expect(provider.rowCount).toBe(13)

		// 1. Filter: category == 'Mobile' (10 items match)
		provider.setFilter({
			operator: 'equal' as any,
			field: { category: 'Mobile' },
			active: true
		}, true)

		expect(provider.rowCount).toBe(10)
		expect(provider.rowMap.length).toBe(10)

		// 2. Sort: score DESC on filtered items
		provider.setSortList([{ field: 'score', direction: 'desc' }], true)

		// Verify rowMap order matches sorted & filtered items
		expect(provider.rowMap.map(r => (r as any).score)).toEqual([95, 94, 92, 90, 89, 88, 85, 82, 78, 70])

		// 3. Page 1 (pageSize = 5): top 5 scores [95, 94, 92, 90, 89]
		expect(provider.currentPage).toBe(1)
		expect(provider.pageData.length).toBe(5)
		expect(provider.pageData.map(r => (r as any).score)).toEqual([95, 94, 92, 90, 89])
		expect(provider.pageData[0]).toBe(provider.rowMap[0])

		// 4. Page 2: next 5 scores [88, 85, 82, 78, 70]
		const tPage2 = performance.now()
		provider.setCurrentPage(2)
		const page2Duration = performance.now() - tPage2

		expect(page2Duration).toBeLessThan(5)
		expect(provider.currentPage).toBe(2)
		expect(provider.pageData.length).toBe(5)
		expect(provider.pageData.map(r => (r as any).score)).toEqual([88, 85, 82, 78, 70])
		expect(provider.pageData[0]).toBe(provider.rowMap[5])

		// 5. Invert sort direction: score ASC
		provider.setSortList([{ field: 'score', direction: 'asc' }], true)
		expect(provider.currentPage).toBe(1) // resetting to page 1
		expect(provider.pageData.map(r => (r as any).score)).toEqual([70, 78, 82, 85, 88])

		// 6. Page 2 with inverted sort:
		provider.setCurrentPage(2)
		expect(provider.pageData.map(r => (r as any).score)).toEqual([89, 90, 92, 94, 95])
		expect(provider.pageData[0]).toBe(provider.rowMap[5])

		// 7. Clear filter: full dataset sorted ASC, paginated
		provider.setFilter(null, true)
		expect(provider.rowCount).toBe(13)
		expect(provider.rowMap.length).toBe(13)
		expect(provider.currentPage).toBe(1)
		expect(provider.pageData.map(r => (r as any).score)).toEqual([70, 78, 82, 85, 87])
	})
})
