import { describe, it, expect, vi } from 'vitest'
import { CTreeServerDataProvider } from './CTreeServerDataProvider'
import { CAPITreeServerDataProvider } from './CAPITreeServerDataProvider'

describe('CTreeServerDataProvider.fetchAll()', () => {
	it('fetches unpaginated rows with pageSize=0 and sideChannel=true without mutating pageData or currentPage', async () => {
		const provider = new CTreeServerDataProvider<{ id: number; parentId: number | null; name: string }>({
			pageSize: 2
		})

		const page1Rows = [
			{ id: 1, parentId: null, name: 'Root 1' },
			{ id: 2, parentId: 1, name: 'Child 1.1' }
		]
		const allRows = [
			...page1Rows,
			{ id: 3, parentId: null, name: 'Root 2' },
			{ id: 4, parentId: 3, name: 'Child 2.1' }
		]

		const handler = vi.fn(async (_page: number, pageSize: number) => {
			if (pageSize === 0) {
				return { rows: allRows, rowCount: allRows.length }
			}
			return { rows: page1Rows, rowCount: allRows.length }
		})

		await provider.setPageDataHandler(handler)
		expect(provider.pageData).toEqual(page1Rows)
		expect(provider.currentPage).toBe(1)

		const fetched = await provider.fetchAll()
		expect(fetched).toEqual(allRows)
		expect(provider.unpaginatedData).toEqual(allRows)
		expect(provider.pageData).toEqual(page1Rows)
		expect(provider.currentPage).toBe(1)

		expect(handler).toHaveBeenLastCalledWith(
			1,
			0,
			provider.filter,
			provider.sortList,
			expect.objectContaining({
				parentKey: 'parentId',
				idKey: 'id',
				paginateBy: 'all',
				expandedByDefault: false
			}),
			expect.objectContaining({ sideChannel: true })
		)
	})

	it('invalidates unpaginatedData on filter, sortList, and refresh()', async () => {
		const provider = new CTreeServerDataProvider<{ id: number; parentId: number | null; name: string }>({
			pageSize: 2
		})
		const allRows = [
			{ id: 1, parentId: null, name: 'Root 1' },
			{ id: 2, parentId: null, name: 'Root 2' }
		]
		await provider.setPageDataHandler(async () => ({ rows: allRows, rowCount: 2 }))

		await provider.fetchAll()
		expect(provider.unpaginatedData).toEqual(allRows)

		await provider.setFilter({ active: true, logic: 'and', conditions: [{ field: 'name', operator: 'eq', value: 'Root 1' }] }, true)
		expect(provider.unpaginatedData).toBeNull()

		await provider.fetchAll()
		expect(provider.unpaginatedData).toEqual(allRows)

		await provider.setSortList([{ field: 'name', direction: 'asc' }], true)
		expect(provider.unpaginatedData).toBeNull()

		await provider.fetchAll()
		expect(provider.unpaginatedData).toEqual(allRows)

		await provider.refresh()
		expect(provider.unpaginatedData).toBeNull()
	})
})

describe('CAPITreeServerDataProvider.fetchAll()', () => {
	it('uses sideChannel=true and pageSize=0 without overwriting pageData', async () => {
		const provider = new CAPITreeServerDataProvider<{ id: number; parentId: number | null; name: string }>({
			pageSize: 1
		})

		const page1Rows = [{ id: 1, parentId: null, name: 'Root 1' }]
		const allRows = [
			{ id: 1, parentId: null, name: 'Root 1' },
			{ id: 2, parentId: null, name: 'Root 2' }
		]

		const registerSpy = vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (_url, opts: any) => {
			if (opts?.query?.pageSize === 0) {
				return { rows: allRows, rowCount: 2 }
			}
			return { rows: page1Rows, rowCount: 2 }
		})

		await provider.setAPIUrl('/api/tree-test')
		expect(provider.pageData).toEqual(page1Rows)

		const fetched = await provider.fetchAll()
		expect(fetched).toEqual(allRows)
		expect(provider.unpaginatedData).toEqual(allRows)
		expect(provider.pageData).toEqual(page1Rows)

		expect(registerSpy).toHaveBeenLastCalledWith(
			'/api/tree-test',
			expect.objectContaining({
				sideChannel: true,
				_generation: undefined,
				query: expect.objectContaining({
					pageNumber: 1,
					pageSize: 0
				})
			})
		)
	})
})

