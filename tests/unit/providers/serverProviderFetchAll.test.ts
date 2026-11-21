import { describe, it, expect, vi } from 'vitest'
import { CFlatServerDataProvider, CTreeServerDataProvider } from '@katlux/providers'
import { useChartData } from '../../../packages/katlux-block-charts/src/runtime/composables/useChartData'

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('BUG-100: Server provider fetchAll() isolation & useChartData default', () => {
	it('(a) concurrent loadPageData() finishing after fetchAll() does not overwrite allData', async () => {
		const allRows = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
		const page1Rows = allRows.slice(0, 10)

		let delayNextPageLoad = false
		let resolvePageLoad!: (val: any) => void
		const pageLoadPromise = new Promise((resolve) => {
			resolvePageLoad = resolve
		})

		const provider = new CFlatServerDataProvider<{ id: number; name: string }>({ pageSize: 10 })
		await provider.setPageDataHandler(async (_page, pageSize) => {
			if (pageSize === 0) {
				return { rows: allRows, rowCount: allRows.length }
			}
			if (delayNextPageLoad) {
				return pageLoadPromise as any
			}
			return { rows: page1Rows, rowCount: allRows.length }
		})

		delayNextPageLoad = true
		const loadPromise = provider.loadPageData({ page: 1 })
		await provider.fetchAll()
		expect(provider.allData).toHaveLength(25)

		// Now the in-flight paginated loadPageData() resolves AFTER fetchAll()
		resolvePageLoad({ rows: page1Rows, rowCount: allRows.length })
		await loadPromise

		expect(provider.pageData).toHaveLength(10)
		expect(provider.allData).toHaveLength(25)
	})

	it('(b) & (c) useChartData defaults fetchAll to true and table page navigation does not truncate chart items', async () => {
		const allRows = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, value: (i + 1) * 10 }))

		const provider = new CFlatServerDataProvider<{ id: number; value: number }>({ pageSize: 10 })
		await provider.setPageDataHandler(async (page, pageSize) => {
			if (pageSize === 0) {
				return { rows: allRows, rowCount: allRows.length }
			}
			const start = (page - 1) * pageSize
			return { rows: allRows.slice(start, start + pageSize), rowCount: allRows.length }
		})

		// No { fetchAll: true } passed — should default to true for server providers
		const { items } = useChartData(provider)
		await flushPromises()

		expect(items.value).toHaveLength(25)

		// Simulate KDatatable navigating to page 2
		await provider.setCurrentPage(2)
		await flushPromises()

		expect(provider.pageData).toHaveLength(10)
		expect(provider.pageData[0].id).toBe(11)
		expect(items.value).toHaveLength(25)
		expect(provider.allData).toHaveLength(25)
	})

	it('CTreeServerDataProvider.fetchAll() uses sideChannel: true and pageSize: 0 without mutating pageData or currentPage', async () => {
		const allTreeRows = [
			{ id: 1, parentId: null, name: 'Root 1' },
			{ id: 2, parentId: 1, name: 'Child 1.1' },
			{ id: 3, parentId: null, name: 'Root 2' }
		]

		const handlerSpy = vi.fn(async (_page: number, pageSize: number) => {
			if (pageSize === 0) {
				return { rows: allTreeRows, rowCount: allTreeRows.length }
			}
			return { rows: allTreeRows.slice(0, 1), rowCount: allTreeRows.length }
		})

		const treeProvider = new CTreeServerDataProvider({ pageSize: 1 })
		await treeProvider.setPageDataHandler(handlerSpy as any)
		await treeProvider.loadPageData()

		expect(treeProvider.pageData).toHaveLength(1)
		expect(treeProvider.currentPage).toBe(1)

		const fetched = await treeProvider.fetchAll()
		expect(fetched).toHaveLength(3)
		expect(treeProvider.pageData).toHaveLength(1)
		expect(treeProvider.currentPage).toBe(1)
		expect(handlerSpy).toHaveBeenLastCalledWith(
			1,
			0,
			treeProvider.filter,
			treeProvider.sortList,
			expect.objectContaining({
				parentKey: 'parentId',
				idKey: 'id'
			}),
			expect.objectContaining({ sideChannel: true })
		)
	})
})
