import { describe, it, expect, vi } from 'vitest'
import { CFlatServerDataProvider, EDataFilterOperator } from '../../packages/katlux-providers/services'
import { useKDatatableLogic } from '../../packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.logic'

describe('KDatatable Server Provider Integration Tests (DEBT-005)', () => {
	it('dispatches server page requests on pagination changes', async () => {
		const handler = vi.fn().mockImplementation((page: number, size: number) => {
			return {
				rowCount: 50,
				rows: Array.from({ length: size }, (_, i) => ({
					id: (page - 1) * size + i + 1,
					title: `Item ${(page - 1) * size + i + 1}`
				}))
			}
		})

		const dp = new CFlatServerDataProvider({ pageSize: 10 })
		await dp.setPageDataHandler(handler)

		const { pageData } = useKDatatableLogic({ dataProvider: dp })

		expect(pageData.value.length).toBe(10)
		expect(pageData.value[0].id).toBe(1)
		expect(handler).toHaveBeenCalledWith(1, 10, null, [], expect.any(Object))

		// Navigate to page 2
		dp.setCurrentPage(2)
		await new Promise(r => setTimeout(r, 20))

		expect(handler).toHaveBeenCalledWith(2, 10, null, [], expect.any(Object))
		expect(dp.pageData[0].id).toBe(11)
	})

	it('dispatches server sorting changes immediately', async () => {
		const handler = vi.fn().mockImplementation((page: number, size: number, filter: any, sortList: any[]) => {
			const isDesc = sortList.some(s => s.field === 'name' && s.direction === 'desc')
			return {
				rowCount: 2,
				rows: isDesc
					? [{ id: 2, name: 'Zara' }, { id: 1, name: 'Alice' }]
					: [{ id: 1, name: 'Alice' }, { id: 2, name: 'Zara' }]
			}
		})

		const dp = new CFlatServerDataProvider()
		await dp.setPageDataHandler(handler)

		const { pageData } = useKDatatableLogic({ dataProvider: dp })
		expect(pageData.value[0].name).toBe('Alice')

		// Apply sort immediately
		dp.setSortList([{ field: 'name', direction: 'desc' }], true)
		await new Promise(r => setTimeout(r, 20))

		expect(handler).toHaveBeenLastCalledWith(1, 10, null, [{ field: 'name', direction: 'desc' }], expect.any(Object))
		expect(pageData.value[0].name).toBe('Zara')
	})

	it('dispatches server filter changes after debounce', async () => {
		const handler = vi.fn().mockImplementation((page: number, size: number, filter: any) => {
			if (filter && filter.active) {
				return {
					rowCount: 1,
					rows: [{ id: 1, name: 'Filtered Alice' }]
				}
			}
			return {
				rowCount: 2,
				rows: [{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }]
			}
		})

		const dp = new CFlatServerDataProvider()
		await dp.setPageDataHandler(handler)

		const { pageData } = useKDatatableLogic({ dataProvider: dp })
		expect(pageData.value.length).toBe(2)

		// Set filter
		dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { name: 'Filtered Alice' },
			active: true
		})

		// Not called immediately due to 300ms debounce
		expect(pageData.value.length).toBe(2)

		// Wait for debounce
		await new Promise(r => setTimeout(r, 350))

		expect(handler).toHaveBeenLastCalledWith(
			1,
			10,
			expect.objectContaining({ active: true }),
			[],
			expect.any(Object)
		)
		expect(pageData.value.length).toBe(1)
		expect(pageData.value[0].name).toBe('Filtered Alice')
	})

	it('synchronizes selectAll across server page data', async () => {
		const dp = new CFlatServerDataProvider()
		await dp.setPageDataHandler(async () => ({
			rowCount: 2,
			rows: [{ id: 101, name: 'First' }, { id: 102, name: 'Second' }]
		}))

		const { selectedRows, selectAll } = useKDatatableLogic({ dataProvider: dp })

		expect(selectAll.value).toBe(false)
		expect(selectedRows.value.length).toBe(0)

		// Toggle select all
		selectAll.value = true
		await new Promise(r => setTimeout(r, 10))

		expect(selectedRows.value.length).toBe(2)
		expect(selectedRows.value.map((r: any) => r.id)).toEqual([101, 102])
		expect(dp.selectedRows.length).toBe(2)
	})
})
