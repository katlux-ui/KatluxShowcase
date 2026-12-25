import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, config } from '@vue/test-utils'
import { nextTick, createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import {
	CFlatClientDataProvider,
	CFlatServerDataProvider,
	CAPIFlatServerDataProvider,
	CTreeServerDataProvider,
	EDataFilterOperator
} from '@katlux/providers'
import { useVirtualDataset } from '#toolkit/composables/useVirtualDataset'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KDatatableModern from '#preset-modern/components/KDatatable/KDatatable.vue'
import KPaginationGlobal from '#toolkit/components/KPagination/KPagination.global.vue'
import { registerPresetComponents, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'

describe('BUG-074: Virtual Dataset Error Recovery, Server Random-Access, SSR Guard & Dynamic itemHeight CSS', () => {
	const originalFetch = (globalThis as any).$fetch
	const origUseAppConfig = (globalThis as any).useAppConfig

	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
		;(globalThis as any).$fetch = originalFetch
		;(globalThis as any).useAppConfig = origUseAppConfig
		clearPresetComponentCache()
	})

	const defaultStubs = {
		KGrid: { template: '<div class="k-grid"><slot /></div>' },
		KLoader: { template: '<div class="k-loader" />' },
		KTooltip: { template: '<div><slot /></div>' },
		KButton: { template: '<button class="k-btn"><slot /></button>' },
		KIcon: { template: '<i />' },
		KPagination: { template: '<div class="k-pagination" />' },
		KBulkActions: { template: '<div class="k-bulk-actions" />' },
		KCheckbox: { template: '<input type="checkbox" />' }
	}

	describe('1. Error Recovery: Failed virtual page fetch is retried and never locks skeletons', () => {
		it('removes failed page from requestedPages on error and retries successfully when scrolled away and back', async () => {
			let failPage3 = true
			const requestedPagesHistory: number[] = []

			const dp = new CFlatServerDataProvider({
				idKey: 'id',
				pageSize: 10
			})

			await dp.setPageDataHandler(async (page, size) => {
				requestedPagesHistory.push(page)
				if (page === 3 && failPage3) {
					throw new Error('Simulated network timeout for page 3')
				}
				const start = (page - 1) * size
				return {
					rowCount: 100,
					rows: Array.from({ length: size }, (_, i) => ({
						id: start + i + 1,
						name: `Row ${start + i + 1}`
					}))
				}
			})

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			const { displayRows, onScroll } = useVirtualDataset({
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400, // 10 rows visible
				buffer: 0,
				pageSize: 10
			})

			await nextTick()
			await new Promise(r => setTimeout(r, 30))

			// Scroll to page 3 (indices 20..29, scrollTop = 800)
			onScroll({ target: { scrollTop: 800, clientHeight: 400, scrollHeight: 4000 } } as any)
			await nextTick()
			await new Promise(r => setTimeout(r, 40))

			expect(requestedPagesHistory).toContain(3)
			// Page 3 failed -> error placeholders shown (permanent skeleton cleared), NOT crashed
			expect(displayRows.value.length).toBeGreaterThan(0)
			expect((displayRows.value[0] as any).__skeleton).toBe(false)
			expect((displayRows.value[0] as any).__error).toBe(true)

			// Network recovers; user scrolls away to page 5 (indices 40..49)
			failPage3 = false
			onScroll({ target: { scrollTop: 1600, clientHeight: 400, scrollHeight: 4000 } } as any)
			await nextTick()
			await new Promise(r => setTimeout(r, 40))

			// Page 5 succeeded despite earlier page 3 failure (queue kept processing)
			expect(displayRows.value[0].id).toBe(41)

			// Scroll back to page 3 -> MUST re-request page 3 and resolve real rows!
			const beforeRetryCount = requestedPagesHistory.filter(p => p === 3).length
			onScroll({ target: { scrollTop: 800, clientHeight: 400, scrollHeight: 4000 } } as any)
			await nextTick()
			await new Promise(r => setTimeout(r, 50))
			await nextTick()

			const afterRetryCount = requestedPagesHistory.filter(p => p === 3).length
			expect(afterRetryCount).toBeGreaterThan(beforeRetryCount)
			expect(displayRows.value[0].id).toBe(21)
			expect(displayRows.value[0].name).toBe('Row 21')
			expect((displayRows.value[0] as any).__skeleton).toBeUndefined()
			warnSpy.mockRestore()
		})

		it('recovers when client provider resolveRangeRows rejects (e.g., decryption failure)', async () => {
			const items = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` }))
			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			await dp.setData(items)

			let shouldThrow = true
			const origResolve = dp.resolveRangeRows.bind(dp)
			const resolveSpy = vi.spyOn(dp, 'resolveRangeRows').mockImplementation(async (s, e, options) => {
				if (s === 20 && shouldThrow) {
					throw new Error('Decryption failed')
				}
				return origResolve(s, e, options)
			})
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			const { onScroll, deliveredRowsCache } = useVirtualDataset({
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 0,
				pageSize: 10
			})

			await nextTick()
			// Scroll to page 3 (index 20)
			onScroll({ target: { scrollTop: 800, clientHeight: 400, scrollHeight: 2000 } } as any)
			await nextTick()
			await new Promise(r => setTimeout(r, 30))
			expect(deliveredRowsCache.value.has(21)).toBe(false)

			// Scroll away and back after recovery
			shouldThrow = false
			onScroll({ target: { scrollTop: 1200, clientHeight: 400, scrollHeight: 2000 } } as any)
			await nextTick()
			await new Promise(r => setTimeout(r, 30))
			onScroll({ target: { scrollTop: 800, clientHeight: 400, scrollHeight: 2000 } } as any)
			await nextTick()
			await new Promise(r => setTimeout(r, 40))

			expect(resolveSpy).toHaveBeenCalledWith(20, 30, expect.objectContaining({ signal: expect.any(AbortSignal) }))
			expect(deliveredRowsCache.value.has(21)).toBe(true)
			warnSpy.mockRestore()
		})
	})

	describe('2. Server Random-Access Virtual Scrolling (No Sequential LoadMore Bottleneck)', () => {
		it('jumps directly to row 50,000 on CFlatServerDataProvider without downloading pages 2..2499', async () => {
			const fetchedPages: number[] = []
			const TOTAL_ROWS = 100_000
			const PAGE_SIZE = 20

			const dp = new CFlatServerDataProvider({
				idKey: 'id',
				pageSize: PAGE_SIZE
			})

			await dp.setPageDataHandler(async (page, size) => {
				fetchedPages.push(page)
				const start = (page - 1) * size
				return {
					rowCount: TOTAL_ROWS,
					rows: Array.from({ length: size }, (_, i) => ({
						id: start + i + 1,
						name: `Server Row ${start + i + 1}`
					}))
				}
			})

			expect(fetchedPages).toEqual([1])

			registerPresetComponents('modern', {
				'./components/KDatatable/KDatatable.vue': KDatatableModern
			})
			;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'modern' } })

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['id', 'name'],
					virtualScroll: true,
					itemHeight: 40,
					viewportHeight: 400, // 10 visible rows
					buffer: 2
				},
				global: { stubs: defaultStubs }
			})

			await nextTick()
			await new Promise(r => setTimeout(r, 30))
			await nextTick()

			// Drag scrollbar directly to row 50,000 (scrollTop = 50,000 * 40 = 2,000,000px)
			const container = wrapper.find('.k-datatable-wrapper')
			container.element.scrollTop = 50_000 * 40
			await container.trigger('scroll')

			await nextTick()
			await new Promise(r => setTimeout(r, 80))
			await nextTick()

			// Must NOT sequentially fetch intermediate pages 2..2499
			expect(fetchedPages.some(p => p >= 2 && p <= 2498)).toBe(false)
			// Page ~2500/2501 (row 50,000 is index 49,999 / 50,000 -> pages 2500 & 2501) fetched directly!
			expect(fetchedPages.some(p => p === 2500 || p === 2501)).toBe(true)
			expect(dp.currentPage).toBe(1) // dp.currentPage invariant preserved

			// DOM actually renders row 50,001 (index 50,000) instead of blank viewport
			const html = wrapper.html()
			expect(html).toContain('Server Row 50001')
		})

		it('supports random-access jump to row 50,000 on CAPIFlatServerDataProvider and invalidates cache on refresh/filter', async () => {
			const fetchedPages: number[] = []
			let version = 1
			const TOTAL_ROWS = 100_000
			const PAGE_SIZE = 20

			const mockFetch = vi.fn().mockImplementation((_url: string, opts?: any) => {
				const pageNumber = opts?.query?.pageNumber ?? 1
				const pageSize = opts?.query?.pageSize ?? PAGE_SIZE
				fetchedPages.push(pageNumber)
				const start = (pageNumber - 1) * pageSize
				return Promise.resolve({
					rowCount: TOTAL_ROWS,
					rows: Array.from({ length: pageSize }, (_, i) => ({
						id: start + i + 1,
						name: `API v${version} Row ${start + i + 1}`
					}))
				})
			})
			;(globalThis as any).$fetch = mockFetch

			const dp = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: PAGE_SIZE
			})
			await dp.setAPIUrl('/api/virtual-server')

			const { displayRows, onScroll } = useVirtualDataset({
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 0,
				pageSize: PAGE_SIZE
			})

			await nextTick()
			await new Promise(r => setTimeout(r, 30))

			// Jump to row 50,000 (index 50,000 -> page 2501)
			onScroll({ target: { scrollTop: 50_000 * 40, clientHeight: 400, scrollHeight: TOTAL_ROWS * 40 } } as any)
			await nextTick()
			await new Promise(r => setTimeout(r, 60))
			await nextTick()

			expect(fetchedPages).toContain(2501)
			expect(fetchedPages.some(p => p >= 2 && p <= 2499)).toBe(false)
			expect(displayRows.value[0].name).toBe('API v1 Row 50001')

			// Refresh invalidates server range cache and virtual dataset cache
			version = 2
			await dp.refresh(true)
			await nextTick()
			await new Promise(r => setTimeout(r, 60))
			await nextTick()

			expect(displayRows.value[0].name).toBe('API v2 Row 50001')

			// Filter invalidates range cache as well
			await dp.setFilter({ operator: EDataFilterOperator.Equal, field: { name: 'x' }, active: true }, true)
			await nextTick()
			await new Promise(r => setTimeout(r, 40))
			expect(fetchedPages[fetchedPages.length - 1]).toBe(2501)
		})

		it('supports random-access resolveRangeRows on CTreeServerDataProvider without downloading preceding pages', async () => {
			const fetchedPages: number[] = []
			const dp = new CTreeServerDataProvider({ idKey: 'id', pageSize: 20 })
			await dp.setPageDataHandler(async (page, size) => {
				fetchedPages.push(page)
				const start = (page - 1) * size
				return {
					rowCount: 10_000,
					rows: Array.from({ length: size }, (_, i) => ({
						id: start + i + 1,
						name: `Node ${start + i + 1}`
					}))
				}
			})

			const rows = await dp.resolveRangeRows(5000, 5020)
			expect(fetchedPages).toEqual([1, 251])
			expect(rows.length).toBe(20)
			expect(rows[0].id).toBe(5001)
		})
	})

	describe('3. SSR Guard: No virtual page loading fires on server', () => {
		it('does not invoke resolveRangeRows during SSR when window is undefined', async () => {
			const dp = new CFlatServerDataProvider({ idKey: 'id', pageSize: 10 })
			const handler = vi.fn().mockResolvedValue({
				rowCount: 100,
				rows: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
			})
			await dp.setPageDataHandler(handler)
			const resolveRangeSpy = vi.spyOn(dp, 'resolveRangeRows')

			// Simulate server environment where window is undefined
			vi.stubGlobal('window', undefined)

			const app = createSSRApp({
				render: () =>
					h(KDatatableGlobal, {
						dataProvider: dp,
						visibleFields: ['id', 'name'],
						virtualScroll: true,
						itemHeight: 40,
						viewportHeight: 400,
						buffer: 5
					})
			})
			app.config.globalProperties.t = (k: string) => k
			for (const [name, comp] of Object.entries(config.global.components || {})) {
				app.component(name, comp as any)
			}
			app.component('KPagination', KPaginationGlobal)

			const html = await renderToString(app)
			expect(html).toContain('k-datatable')
			expect(resolveRangeSpy).not.toHaveBeenCalled()
		})

		it('does invoke ensureVisiblePagesLoaded on client when window is defined (positive dual case)', async () => {
			const items = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			await dp.setData(items)
			const resolveSpy = vi.spyOn(dp, 'resolveRangeRows')

			useVirtualDataset({
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 5
			})

			await nextTick()
			await new Promise(r => setTimeout(r, 30))

			// Window is defined -> page 2 (from buffer) is resolved automatically
			expect(resolveSpy).toHaveBeenCalled()
		})
	})

	describe('4. Dynamic itemHeight CSS Variable Safety & Per-Row Heights', () => {
		it('never writes function source code into CSS variables and sets dynamic row heights on KDatatableModern', async () => {
			const items = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
			const dp = new CFlatClientDataProvider({ pageSize: 20 })
			await dp.setData(items)

			const dynamicHeight = (_item: any, index: number) => (index % 2 === 0 ? 60 : 40)

			registerPresetComponents('modern', {
				'./components/KDatatable/KDatatable.vue': KDatatableModern
			})
			;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'modern' } })

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['id', 'name'],
					virtualScroll: true,
					itemHeight: dynamicHeight,
					viewportHeight: 300,
					buffer: 2
				},
				global: { stubs: defaultStubs }
			})

			await nextTick()

			const rootEl = wrapper.find('.k-datatable')
			const rootStyleAttr = rootEl.attributes('style') || ''

			// Must NEVER contain function source code or => inside style / CSS vars
			expect(rootStyleAttr).not.toContain('=>')
			expect(rootStyleAttr).not.toContain('function')
			expect(rootStyleAttr).not.toContain('--k-datatable-row-height')
			expect(rootStyleAttr).not.toContain('--virtual-item-height')

			// Prefix sum total height: 10 * 60 + 10 * 40 = 1000px
			expect(rootStyleAttr).toContain('--virtual-total-height: 1000px')

			// Individual rows have matching dynamic heights (60px even, 40px odd)
			const dataRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
			expect(dataRows.length).toBeGreaterThan(2)
			expect(dataRows[0].attributes('style')).toContain('height: 60px')
			expect(dataRows[0].attributes('style')).toContain('--k-datatable-row-height: 60px')
			expect(dataRows[1].attributes('style')).toContain('height: 40px')
			expect(dataRows[1].attributes('style')).toContain('--k-datatable-row-height: 40px')

			// Verify bottom spacer matches prefix-sum offset: 1000 - sum(0..end-1)
			const expectedCovered = dataRows.reduce((acc, _r, idx) => acc + (idx % 2 === 0 ? 60 : 40), 0)
			const bottomSpacer = wrapper.find('tr.k-virtual-spacer.is-bottom')
			expect(bottomSpacer.attributes('style')).toContain(`--spacer-height: ${1000 - expectedCovered}px`)
		})

		it('sets per-row heights on KDatatableDefault when itemHeight is a function and keeps numeric CSS var when numeric', async () => {
			const items = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			await dp.setData(items)

			;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'default' } })
			const dynamicWrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['id', 'name'],
					virtualScroll: true,
					itemHeight: (_item: any, index: number) => (index % 2 === 0 ? 60 : 40),
					viewportHeight: 300,
					buffer: 1
				},
				global: { stubs: defaultStubs }
			})

			await nextTick()

			const dynRootStyle = dynamicWrapper.find('.k-datatable').attributes('style') || ''
			expect(dynRootStyle).not.toContain('=>')
			expect(dynRootStyle).not.toContain('--virtual-item-height')

			const dynRows = dynamicWrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
			expect(dynRows[0].attributes('style')).toContain('height: 60px')
			expect(dynRows[1].attributes('style')).toContain('height: 40px')

			// Positive dual case: numeric itemHeight sets --k-datatable-row-height and --virtual-item-height cleanly
			registerPresetComponents('modern', {
				'./components/KDatatable/KDatatable.vue': KDatatableModern
			})
			;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'modern' } })
			const numericModernWrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['id', 'name'],
					virtualScroll: true,
					itemHeight: 56,
					viewportHeight: 300
				},
				global: { stubs: defaultStubs }
			})

			await nextTick()
			const numStyle = numericModernWrapper.find('.k-datatable').attributes('style') || ''
			expect(numStyle).toContain('--k-datatable-row-height: 56px')
			expect(numStyle).toContain('--virtual-item-height: 56px')
			const numRows = numericModernWrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
			expect(numRows[0].attributes('style')).toBeUndefined()
		})
	})
})

