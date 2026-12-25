import { describe, it, expect, vi } from 'vitest'
import { CTreeServerDataProvider } from '#providers/DataProvider/CTreeServerDataProvider'
import { CAPITreeServerDataProvider } from '#providers/DataProvider/CAPITreeServerDataProvider'

describe('CTreeServerDataProvider.fetchAll()', () => {
	it('fetches unpaginated rows with pageSize 0 and sideChannel: true without mutating pageData or currentPage', async () => {
		const provider = new CTreeServerDataProvider({ pageSize: 2 })
		const page1Rows = [
			{ id: 1, parentId: null, name: 'Root 1' },
			{ id: 2, parentId: 1, name: 'Child 1' }
		]
		const allRows = [
			...page1Rows,
			{ id: 3, parentId: null, name: 'Root 2' },
			{ id: 4, parentId: 3, name: 'Child 2' }
		]

		const handler = vi.fn(async (_page: number, pageSize: number) => {
			if (pageSize === 0) {
				return { rows: allRows, rowCount: allRows.length }
			}
			return { rows: page1Rows, rowCount: allRows.length }
		})

		await provider.setPageDataHandler(handler)
		await provider.loadPageData()

		expect(provider.pageData).toEqual(page1Rows)
		expect(provider.currentPage).toBe(1)

		const fetched = await provider.fetchAll()
		expect(fetched).toEqual(allRows)
		expect(provider.pageData).toEqual(page1Rows)
		expect(provider.currentPage).toBe(1)
		expect(handler).toHaveBeenLastCalledWith(
			1,
			0,
			provider.filter,
			provider.sortList,
			expect.objectContaining({ parentKey: 'parentId', idKey: 'id' }),
			{ sideChannel: true }
		)
	})

	it('caches unpaginated rows and invalidates on filter, sortList, and refresh()', async () => {
		const provider = new CTreeServerDataProvider({ pageSize: 2 })
		let callCount = 0
		const handler = vi.fn(async (_page: number, pageSize: number) => {
			if (pageSize === 0) {
				callCount++
				return { rows: [{ id: callCount, parentId: null, name: `Row ${callCount}` }], rowCount: 1 }
			}
			return { rows: [], rowCount: 0 }
		})

		await provider.setPageDataHandler(handler)
		const first = await provider.fetchAll()
		const second = await provider.fetchAll()
		expect(first).toEqual(second)
		expect(callCount).toBe(1)

		provider.filter = { active: true, field: { name: 'Row' }, operator: 'contains' as any }
		const afterFilter = await provider.fetchAll()
		expect(afterFilter).not.toEqual(first)
		expect(callCount).toBe(2)

		provider.sortList = [{ field: 'name', direction: 'asc' }]
		await provider.fetchAll()
		expect(callCount).toBe(3)

		await provider.refresh()
		await provider.fetchAll({ disableCache: true })
		expect(callCount).toBe(4)
	})

	it('CAPITreeServerDataProvider.fetchAll() does not mutate _requestGeneration or pageData', async () => {
		const provider = new CAPITreeServerDataProvider({ pageSize: 2 })
		const page1Rows = [{ id: 1, parentId: null, name: 'Root 1' }]
		const allRows = [
			{ id: 1, parentId: null, name: 'Root 1' },
			{ id: 2, parentId: null, name: 'Root 2' }
		]

		await provider.setPageDataHandler(async (_page: number, pageSize: number) => ({
			rows: pageSize === 0 ? allRows : page1Rows,
			rowCount: allRows.length
		}))
		await provider.loadPageData()

		const genBefore = (provider as any)._requestGeneration
		const fetched = await provider.fetchAll()

		expect(fetched).toEqual(allRows)
		expect(provider.pageData).toEqual(page1Rows)
		expect((provider as any)._requestGeneration).toBe(genBefore)
	})

	it('exposes fetched rows via allData/unpaginatedData and invalidates cache on refresh(true) without disableCache', async () => {
		const provider = new CTreeServerDataProvider({ pageSize: 1 })
		let version = 0
		await provider.setPageDataHandler(async (_page: number, pageSize: number) => {
			if (pageSize === 0) {
				version++
				return {
					rows: [
						{ id: 1, parentId: null, name: `Root v${version}` },
						{ id: 2, parentId: 1, name: `Child v${version}` }
					],
					rowCount: 2
				}
			}
			return { rows: [{ id: 1, parentId: null, name: `Root v${version}` }], rowCount: 2 }
		})

		const notified = vi.fn()
		provider.subscribe(notified)

		const first = await provider.fetchAll()
		expect(first.length).toBe(2)
		expect(provider.allData).toEqual(first)
		expect(provider.unpaginatedData).toEqual(first)
		expect(notified).toHaveBeenCalled()

		// refresh(true) must invalidate the unpaginated cache so fetchAll() refetches fresh data
		await provider.refresh(true)
		expect(provider.unpaginatedData).toBeNull()
		expect(provider.allData).toEqual([])

		const second = await provider.fetchAll()
		expect(version).toBe(2)
		expect(second[0].name).toBe('Root v2')
		expect(provider.allData).toEqual(second)
	})

	it('invalidates CAPITreeServerDataProvider unpaginated cache on create, update, and delete mutations', async () => {
		const provider = new CAPITreeServerDataProvider({ pageSize: 1, refreshOnMutation: false })
		provider.apiUrl = '/api/tree-items'
		;(provider as any).requestProvider.registerRequest = vi.fn().mockResolvedValue({ ok: true })

		let version = 0
		await provider.setPageDataHandler(async (_page: number, pageSize: number) => {
			if (pageSize === 0) {
				version++
				return { rows: [{ id: 1, parentId: null, name: `Item v${version}` }], rowCount: 1 }
			}
			return { rows: [], rowCount: 0 }
		})

		await provider.fetchAll()
		expect(version).toBe(1)
		expect(provider.allData[0].name).toBe('Item v1')

		await provider.create({ id: 2, parentId: null, name: 'New' })
		expect(provider.unpaginatedData).toBeNull()
		await provider.fetchAll()
		expect(version).toBe(2)

		await provider.update({ id: 1, parentId: null, name: 'Updated' })
		expect(provider.unpaginatedData).toBeNull()
		await provider.fetchAll()
		expect(version).toBe(3)

		await provider.delete([{ id: 1, parentId: null, name: 'Updated' }])
		expect(provider.unpaginatedData).toBeNull()
		await provider.fetchAll()
		expect(version).toBe(4)
	})

	it('preserves unpaginated cache across page navigation (setCurrentPage)', async () => {
		const page1Rows = [{ id: 1, parentId: null, name: 'Root 1' }]
		const page2Rows = [{ id: 2, parentId: null, name: 'Root 2' }]
		const allRows = [...page1Rows, ...page2Rows]
		const provider = new CTreeServerDataProvider({ pageSize: 1 })
		let fetchAllCalls = 0
		await provider.setPageDataHandler(async (page: number, pageSize: number) => {
			if (pageSize === 0) {
				fetchAllCalls++
				return { rows: allRows, rowCount: allRows.length }
			}
			return { rows: page === 1 ? page1Rows : page2Rows, rowCount: allRows.length }
		})

		const fetched = await provider.fetchAll()
		expect(fetched).toEqual(allRows)
		expect(fetchAllCalls).toBe(1)

		await provider.setCurrentPage(2)
		expect(provider.pageData).toEqual(page2Rows)
		expect(provider.unpaginatedData).toEqual(allRows)
		expect(provider.allData).toEqual(allRows)

		// Subsequent fetchAll() without disableCache should still return cached rows
		const cached = await provider.fetchAll()
		expect(cached).toEqual(allRows)
		expect(fetchAllCalls).toBe(1)
	})
})
