import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import KDatatableDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue'
import { CAPIFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider'
import { CFlatServerDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatServerDataProvider'
import { CAPIFlatServerDataProvider } from '../../packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider'
import { VIRTUAL_MINIMAL_STUBS } from './KDatatable.virtual.fixtures'

describe('KDatatable Virtual Scrolling API & Server Pagination (TASK-002 / BUG-021 / BUG-050)', () => {
	const originalFetch = (globalThis as any).$fetch

	afterEach(() => {
		(globalThis as any).$fetch = originalFetch
	})

	it('mounts KDatatable with CAPIFlatClientDataProvider, fetches once and renders virtual scrolling purely client-side (BUG-021)', async () => {
		const allUsers = Array.from({ length: 30 }, (_, i) => ({
			id: i + 1,
			name: `User ${i + 1}`,
			email: `user${i + 1}@example.com`
		}))

		const mockFetch = vi.fn().mockResolvedValue({ rows: allUsers, rowCount: 30 })
			; (globalThis as any).$fetch = mockFetch

		const dp = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10
		})

		await dp.setAPIUrl('/api/users')

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(dp.rowCount).toBe(30)
		expect(dp.allData.length).toBe(30)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 2
			},
			global: {
				stubs: VIRTUAL_MINIMAL_STUBS
			}
		})

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		// Initial window renders ~12-15 rows (viewport 10 + buffer 2)
		let renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows.length).toBeLessThanOrEqual(16)
		expect(renderedRows[0].text()).toContain('User 1')

		// Scroll down to row 10 (scrollTop = 400)
		const container = wrapper.find('.datatable-container')
		expect(container.exists()).toBe(true)

		container.element.scrollTop = 400
		await container.trigger('scroll')

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		// Verify new virtual window includes subsequent rows without extra HTTP requests
		expect(mockFetch).toHaveBeenCalledTimes(1) // Still exactly 1 request
		renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		const allText = renderedRows.map(r => r.text()).join(' ')
		expect(allText).toContain('User 11')
	})

	it('mounts KDatatable in virtual mode with paginated CAPIFlatClientDataProvider, progressively accumulating pages on scroll (BUG-050)', async () => {
		const allUsers = Array.from({ length: 30 }, (_, i) => ({
			id: i + 1,
			name: `User ${i + 1}`,
			email: `user${i + 1}@example.com`
		}))

		const mockFetch = vi.fn().mockImplementation((url: string, opts?: any) => {
			const pageNumber = opts?.query?.pageNumber ?? 1
			const pageSize = opts?.query?.pageSize ?? 10
			const start = (pageNumber - 1) * pageSize
			const rows = allUsers.slice(start, start + pageSize)
			return Promise.resolve({ rows, rowCount: 30 })
		})
		;(globalThis as any).$fetch = mockFetch

		const dp = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10
		})

		await dp.setAPIUrl('/api/users')

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(dp.rowCount).toBe(30)
		expect(dp.allData.length).toBe(10)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 2
			},
			global: {
				stubs: VIRTUAL_MINIMAL_STUBS
			}
		})

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		// Initial window renders page 1 rows
		let renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows[0].text()).toContain('User 1')
		expect(dp.allData.length).toBe(10)

		// Scroll down to row 10 (scrollTop = 400)
		const container = wrapper.find('.datatable-container')
		expect(container.exists()).toBe(true)

		container.element.scrollTop = 400
		await container.trigger('scroll')

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 80))
		await wrapper.vm.$nextTick()

		// Verify page 2 and page 3 were accumulated as needed
		expect(dp.allData.length).toBeGreaterThanOrEqual(20)
		expect(dp.allData[0].name).toBe('User 1') // Page 1 preserved!
		expect(dp.allData[10].name).toBe('User 11') // Page 2 present!

		renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		const allText = renderedRows.map(r => r.text()).join(' ')
		expect(allText).toContain('User 11')
	})

	it('mounts KDatatable in virtual mode with CFlatServerDataProvider, accumulating pages 1 -> 2 -> 3 on scroll without blank windows (BUG-050)', async () => {
		const dp = new CFlatServerDataProvider({
			idKey: 'id',
			pageSize: 10
		})

		await dp.setPageDataHandler(async (currentPage, pageSize) => {
			const start = (currentPage - 1) * pageSize
			const rows = Array.from({ length: pageSize }, (_, i) => ({
				id: start + i + 1,
				name: `Server User ${start + i + 1}`,
				email: `server${start + i + 1}@example.com`
			}))
			return { rows, rowCount: 30 }
		})

		expect(dp.rowCount).toBe(30)
		expect(dp.allData.length).toBe(10)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 2
			},
			global: {
				stubs: VIRTUAL_MINIMAL_STUBS
			}
		})

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		// Initial window renders Server User 1
		let renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows[0].text()).toContain('Server User 1')

		// Scroll to row 10 (scrollTop = 400)
		const container = wrapper.find('.datatable-container')
		container.element.scrollTop = 400
		await container.trigger('scroll')

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 80))
		await wrapper.vm.$nextTick()

		// Verify accumulation and DOM rendering
		expect(dp.allData.length).toBeGreaterThanOrEqual(20)
		expect(dp.allData[0].name).toBe('Server User 1') // Page 1 preserved!
		expect(dp.allData[10].name).toBe('Server User 11') // Page 2 present!

		renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		const allText = renderedRows.map(r => r.text()).join(' ')
		expect(allText).toContain('Server User 11')
	})

	it('mounts KDatatable in virtual mode with CAPIFlatServerDataProvider, accumulating pages on scroll (BUG-050)', async () => {
		const mockFetch = vi.fn().mockImplementation((url: string, opts?: any) => {
			const pageNumber = opts?.query?.pageNumber ?? 1
			const pageSize = opts?.query?.pageSize ?? 10
			const start = (pageNumber - 1) * pageSize
			const rows = Array.from({ length: pageSize }, (_, i) => ({
				id: start + i + 1,
				name: `API Server User ${start + i + 1}`,
				email: `apiserver${start + i + 1}@example.com`
			}))
			return Promise.resolve({ rows, rowCount: 30 })
		})
		;(globalThis as any).$fetch = mockFetch

		const dp = new CAPIFlatServerDataProvider({
			idKey: 'id',
			pageSize: 10
		})

		await dp.setAPIUrl('/api/server-users')

		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(dp.rowCount).toBe(30)
		expect(dp.allData.length).toBe(10)

		const wrapper = mount(KDatatableDefault, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 2
			},
			global: {
				stubs: VIRTUAL_MINIMAL_STUBS
			}
		})

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 50))
		await wrapper.vm.$nextTick()

		let renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows[0].text()).toContain('API Server User 1')

		// Scroll to row 10 (scrollTop = 400)
		const container = wrapper.find('.datatable-container')
		container.element.scrollTop = 400
		await container.trigger('scroll')

		await wrapper.vm.$nextTick()
		await new Promise(resolve => setTimeout(resolve, 80))
		await wrapper.vm.$nextTick()

		expect(dp.allData.length).toBeGreaterThanOrEqual(20)
		expect(dp.allData[0].name).toBe('API Server User 1')
		expect(dp.allData[10].name).toBe('API Server User 11')

		renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		const allText = renderedRows.map(r => r.text()).join(' ')
		expect(allText).toContain('API Server User 11')
	})

	it('prevents duplicate rows via idKey deduplication when server returns full dataset on subsequent page (BUG-050)', async () => {
		const fullDataset = Array.from({ length: 30 }, (_, i) => ({
			id: i + 1,
			name: `Full Dataset User ${i + 1}`,
			email: `fulldataset${i + 1}@example.com`
		}))

		let fetchCount = 0
		const mockFetch = vi.fn().mockImplementation(() => {
			fetchCount++
			if (fetchCount === 1) {
				// Page 1: only first 10 rows
				return Promise.resolve({ rows: fullDataset.slice(0, 10), rowCount: 30 })
			}
			// Page 2: server returns the FULL dataset (all 30 rows)
			return Promise.resolve({ rows: fullDataset, rowCount: 30 })
		})
		;(globalThis as any).$fetch = mockFetch

		const dp = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10
		})

		await dp.setAPIUrl('/api/full-users')
		expect(dp.allData.length).toBe(10)

		// loadMore simulates page 2 fetch returning full dataset
		await dp.loadMore()

		// Deduplication ensures exactly 30 unique rows in allData (no duplicate ids 1..10)
		expect(dp.allData.length).toBe(30)
		const ids = dp.allData.map(r => (r as any).id)
		const uniqueIds = new Set(ids)
		expect(uniqueIds.size).toBe(30)
	})
})

