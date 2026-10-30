import { describe, it, expect } from 'vitest'
import { effectScope, ref, computed, nextTick } from 'vue'
import { CFlatClientDataProvider, EDataFilterOperator } from '@katlux/providers'
import { useDataProvider } from './useDataProvider'

describe('useDataProvider Composable Adapter', () => {
	it('should sync state from standalone CFlatClientDataProvider', () => {
		const scope = effectScope()
		scope.run(() => {
			const provider = new CFlatClientDataProvider({ pageSize: 5 })
			provider.setData([
				{ id: 1, name: 'Alice' },
				{ id: 2, name: 'Bob' },
				{ id: 3, name: 'Charlie' },
				{ id: 4, name: 'Dave' },
				{ id: 5, name: 'Eve' },
				{ id: 6, name: 'Frank' },
			])

			const { pageData, rowCount, currentPage, pageSize, loading } = useDataProvider(provider)

			expect(rowCount.value).toBe(6)
			expect(currentPage.value).toBe(1)
			expect(pageSize.value).toBe(5)
			expect(pageData.value.length).toBe(5)
			expect(pageData.value[0].name).toBe('Alice')
			expect(loading.value).toBe(false)
		})
		scope.stop()
	})

	it('should reactively update when provider data changes', () => {
		const scope = effectScope()
		scope.run(() => {
			const provider = new CFlatClientDataProvider({ pageSize: 10 })
			const { pageData, rowCount } = useDataProvider(provider)

			expect(pageData.value.length).toBe(0)
			expect(rowCount.value).toBe(0)

			provider.setData([
				{ id: 10, title: 'Item 1' },
				{ id: 20, title: 'Item 2' },
			])

			expect(pageData.value.length).toBe(2)
			expect(rowCount.value).toBe(2)
			expect(pageData.value[1].title).toBe('Item 2')
		})
		scope.stop()
	})

	it('should support pagination and filtering via composable methods', () => {
		const scope = effectScope()
		scope.run(() => {
			const provider = new CFlatClientDataProvider({ pageSize: 2 })
			provider.setData([
				{ id: 1, tag: 'dev' },
				{ id: 2, tag: 'qa' },
				{ id: 3, tag: 'dev' },
				{ id: 4, tag: 'prod' },
			])

			const { pageData, currentPage, setCurrentPage, setFilter, loadPageData } = useDataProvider(provider)

			expect(pageData.value.length).toBe(2)
			expect(pageData.value[0].id).toBe(1)

			// Next page
			setCurrentPage(2)
			expect(currentPage.value).toBe(2)
			expect(pageData.value[0].id).toBe(3)

			// Filter by tag == dev (and reset to page 1)
			setFilter({
				operator: EDataFilterOperator.Equal,
				field: { tag: 'dev' },
				active: true
			})
			setCurrentPage(1)
			expect(pageData.value.length).toBe(2)
			expect(pageData.value.map(i => i.id)).toEqual([1, 3])
		})
		scope.stop()
	})

	it('should clean up subscription on scope disposal', () => {
		let provider: CFlatClientDataProvider
		let pageDataRef: any

		const scope = effectScope()
		scope.run(() => {
			provider = new CFlatClientDataProvider()
			const { pageData } = useDataProvider(provider)
			pageDataRef = pageData
			provider.setData([{ id: 1 }])
			expect(pageDataRef.value.length).toBe(1)
		})

		// Stop scope (unmount)
		scope.stop()

		// Further updates to provider should not throw
		provider!.setData([{ id: 1 }, { id: 2 }])
	})

	it('should reactively switch providers when passed a getter function', async () => {
		const providerA = new CFlatClientDataProvider()
		providerA.setData([{ id: 1, title: 'Old 1' }, { id: 2, title: 'Old 2' }])

		const providerB = new CFlatClientDataProvider()
		providerB.setData([{ id: 10, title: 'New 1' }, { id: 20, title: 'New 2' }, { id: 30, title: 'New 3' }])

		const active = ref(providerA)

		const scope = effectScope()
		await scope.run(async () => {
			const { pageData, rowCount } = useDataProvider(() => active.value)
			expect(pageData.value.length).toBe(2)
			expect(rowCount.value).toBe(2)

			// Swap provider
			active.value = providerB
			await nextTick()

			expect(pageData.value.length).toBe(3)
			expect(rowCount.value).toBe(3)
			expect(pageData.value[0].id).toBe(10)
		})
		scope.stop()
	})

	it('should support two-way binding with external reactive refs (Pinia-ready pattern)', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 2 })
		provider.setData([
			{ id: 1, name: 'Item 1' },
			{ id: 2, name: 'Item 2' },
			{ id: 3, name: 'Item 3' },
			{ id: 4, name: 'Item 4' },
		])

		// Simulated Pinia store refs
		const externalPage = ref(1)
		const externalPageSize = ref(2)

		const scope = effectScope()
		await scope.run(async () => {
			const { pageData, currentPage, pageSize } = useDataProvider(provider, {
				currentPage: externalPage,
				pageSize: externalPageSize,
			})

			expect(currentPage.value).toBe(1)
			expect(pageData.value[0].id).toBe(1)

			// 1. External store update -> syncs down to provider and pageData
			externalPage.value = 2
			await nextTick()
			expect(provider.currentPage).toBe(2)
			expect(pageData.value[0].id).toBe(3)

			// 2. Provider mutation -> syncs up to external store ref
			provider.setCurrentPage(1)
			await nextTick()
			expect(externalPage.value).toBe(1)
			expect(pageData.value[0].id).toBe(1)

			// 3. Page size sync
			externalPageSize.value = 4
			await nextTick()
			expect(provider.pageSize).toBe(4)
			expect(pageData.value.length).toBe(4)
		})
		scope.stop()
	})

	it('should expose getState() and setState() helpers', () => {
		const provider = new CFlatClientDataProvider({ pageSize: 5 })
		provider.setData([{ id: 10 }, { id: 20 }, { id: 30 }])

		const scope = effectScope()
		scope.run(() => {
			const { getState, setState, currentPage, pageSize } = useDataProvider(provider)

			expect(getState().rowCount).toBe(3)
			expect(getState().currentPage).toBe(1)

			setState({ currentPage: 2, pageSize: 2 })
			expect(currentPage.value).toBe(2)
			expect(pageSize.value).toBe(2)
		})
		scope.stop()
	})

	it('should invalidate computed properties and trigger watch callbacks via stateVersion when mutating provider directly', async () => {
		const scope = effectScope()
		await scope.run(async () => {
			const provider = new CFlatClientDataProvider({ pageSize: 10 })
			provider.setData([
				{ id: 1, name: 'Zebra' },
				{ id: 2, name: 'Apple' },
				{ id: 3, name: 'Mango' }
			])

			const { pageData, stateVersion, sortList, filter } = useDataProvider(() => provider)

			// Computed that bridges non-reactive provider properties via stateVersion
			const sortedNames = computed(() => {
				const _ = stateVersion.value
				return pageData.value.map((r: any) => r.name)
			})

			expect(sortedNames.value).toEqual(['Zebra', 'Apple', 'Mango'])

			// Mutate sortList on provider directly
			provider.setSortList([{ field: 'name', direction: 'asc' }], true)
			await nextTick()

			expect(sortedNames.value).toEqual(['Apple', 'Mango', 'Zebra'])
			expect(sortList.value).toEqual([{ field: 'name', direction: 'asc' }])

			// Mutate filter on provider directly
			provider.setFilter({ operator: EDataFilterOperator.Equal, field: { name: 'Apple' }, active: true }, true)
			await nextTick()

			expect(sortedNames.value).toEqual(['Apple'])
			expect(filter.value?.active).toBe(true)
		})
		scope.stop()
	})
})
