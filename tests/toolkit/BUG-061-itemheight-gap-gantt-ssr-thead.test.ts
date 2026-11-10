import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, ref, nextTick, defineComponent } from 'vue'
import { useVirtualScroll } from '../../packages/katlux-toolkit/src/runtime/composables/useVirtualScroll'
import { useVirtualDataset } from '../../packages/katlux-toolkit/src/runtime/composables/useVirtualDataset'
import { useKGanttLogic } from '../../packages/katlux-toolkit/src/runtime/components/KGantt/KGantt.logic'
import KDataIteratorDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue'
import KDataIteratorGlobal from '../../packages/katlux-toolkit/src/runtime/components/KDatatable/KDataIterator.global.vue'
import KDatatableDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue'
import { CFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CTreeClientDataProvider'
import { EDataFilterOperator } from '../../packages/katlux-providers/services/types'

describe('BUG-061: Toolkit Virtual Scroll Dynamic itemHeight, gap, thead offset & Gantt SSR now', () => {
	const defaultStubs = {
		KGrid: { template: '<div class="k-grid"><slot /></div>' },
		KLoader: { template: '<div class="k-loader" />' },
		KTooltip: { template: '<div><slot /></div>' },
		KButton: { template: '<button class="k-btn" @click="$emit(\'click\')"><slot /></button>' },
		KIcon: { template: '<i />' },
		KPagination: { template: '<div class="k-pagination" />' },
		KBulkActions: { template: '<div class="k-bulk-actions" />' },
		KCheckbox: { template: '<input type="checkbox" />' }
	}

	describe('1. Dynamic itemHeight in useVirtualScroll & useVirtualDataset unwraps Ref/ComputedRef', () => {
		it('supports dynamic itemHeight wrapped in ComputedRef inside useVirtualScroll', () => {
			const items = Array.from({ length: 10 }, (_, i) => ({ id: i, name: `Item ${i}` }))
			// Dynamic height: even index = 60px, odd index = 30px
			const dynamicFn = (item: any, index: number) => (index % 2 === 0 ? 60 : 30)
			const heightRef = computed(() => dynamicFn)

			const vs = useVirtualScroll({
				items: ref(items),
				itemHeight: heightRef,
				virtualScroll: true,
				containerHeight: 200,
				buffer: 1
			})

			// 10 items: 5 * 60 + 5 * 30 = 300 + 150 = 450 totalHeight
			expect(vs.totalHeight.value).toBe(450)
			// At scrollTop = 0, first item is height 60
			expect(vs.topSpacerHeight.value).toBe(0)
		})

		it('supports dynamic itemHeight wrapped in useVirtualDataset and KDatatable', async () => {
			const items = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }))
			const dp = new CFlatClientDataProvider({ pageSize: 20 })
			await dp.setData(items)

			const dynamicFn = (row: any, index: number) => (index % 2 === 0 ? 80 : 40)

			const vd = useVirtualDataset({
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: computed(() => dynamicFn),
				viewportHeight: 300
			})

			// 20 items: 10 * 80 + 10 * 40 = 800 + 400 = 1200 totalHeight
			expect(vd.totalHeight.value).toBe(1200)

			// Mount KDatatable with itemHeight function
			const wrapper = mount(KDatatableDefault, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: dynamicFn,
					viewportHeight: 300
				},
				global: { stubs: defaultStubs }
			})

			expect(wrapper.exists()).toBe(true)
			expect(wrapper.find('.k-datatable').classes()).toContain('is-virtual-scroll')
		})
	})

	describe('2. KDataIterator gap prop and effectivePitchHeight', () => {
		it('defaults gap to 10 and binds to effectivePitchHeight and CSS --k-data-iterator-gap', async () => {
			const items = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, title: `Task ${i + 1}` }))
			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			await dp.setData(items)

			const wrapper = mount(KDataIteratorDefault, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: 50
					// gap omitted: should default to 10
				},
				global: { stubs: defaultStubs }
			})

			const rootEl = wrapper.find('.k-data-iterator')
			expect(rootEl.attributes('style')).toContain('--k-data-iterator-gap: 10px')

			const virtualContainer = wrapper.find('.k-data-iterator-virtual-container')
			expect(virtualContainer.attributes('style')).toContain('--k-data-iterator-gap: 10px')
			// Total pitch = 50 + 10 = 60px. 10 items * 60 = 600px total
			expect(virtualContainer.attributes('style')).toContain('--virtual-total-height: 600px')
		})

		it('applies custom gap prop (e.g. 24px) to pitch calculation and CSS var', async () => {
			const items = Array.from({ length: 5 }, (_, i) => ({ id: i + 1, title: `Card ${i + 1}` }))
			const dp = new CFlatClientDataProvider({ pageSize: 5 })
			await dp.setData(items)

			const wrapper = mount(KDataIteratorDefault, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: 70,
					gap: 24
				},
				global: { stubs: defaultStubs }
			})

			const rootEl = wrapper.find('.k-data-iterator')
			expect(rootEl.attributes('style')).toContain('--k-data-iterator-gap: 24px')

			const virtualContainer = wrapper.find('.k-data-iterator-virtual-container')
			expect(virtualContainer.attributes('style')).toContain('--k-data-iterator-gap: 24px')
			// Pitch = 70 + 24 = 94px. 5 items * 94 = 470px
			expect(virtualContainer.attributes('style')).toContain('--virtual-total-height: 470px')
		})

		it('supports dynamic itemHeight function with gap in KDataIterator', async () => {
			const items = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, title: `Card ${i + 1}` }))
			const dp = new CFlatClientDataProvider({ pageSize: 6 })
			await dp.setData(items)

			// Custom height: 50 for even, 30 for odd. gap = 15.
			// Pitches: 65, 45, 65, 45, 65, 45 -> sum = 330
			const dynamicFn = (row: any, idx: number) => (idx % 2 === 0 ? 50 : 30)

			const wrapper = mount(KDataIteratorDefault, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: dynamicFn,
					gap: 15
				},
				global: { stubs: defaultStubs }
			})

			const virtualContainer = wrapper.find('.k-data-iterator-virtual-container')
			expect(virtualContainer.attributes('style')).toContain('--virtual-total-height: 330px')
		})
	})

	describe('3. KGantt baseNow SSR/Client Hydration Consistency', () => {
		it('rounds default baseNow to the start of the current UTC day', () => {
			const dp = new CTreeClientDataProvider({ idKey: 'id', parentKey: 'parentId' })

			// Call 1 at now
			const ganttLogic1 = useKGanttLogic({
				dataProvider: dp,
				columns: []
			})

			const start1 = ganttLogic1.globalDateRange.value.start
			const end1 = ganttLogic1.globalDateRange.value.end

			// Verify baseNow was rounded to UTC midnight (divisible by 86,400,000)
			const expectedMidnight = Math.floor(Date.now() / 86_400_000) * 86_400_000
			expect(start1).toBe(expectedMidnight - 15 * 86_400_000)
			expect(end1).toBe(expectedMidnight + 45 * 86_400_000)

			// Mock Date.now progressing by 5000ms within the same day
			const originalNow = Date.now
			try {
				Date.now = () => expectedMidnight + 5000000 // 5000 seconds later into the same day
				const ganttLogic2 = useKGanttLogic({
					dataProvider: dp,
					columns: []
				})
				expect(ganttLogic2.globalDateRange.value.start).toBe(start1)
				expect(ganttLogic2.globalDateRange.value.end).toBe(end1)
			} finally {
				Date.now = originalNow
			}
		})
	})

	describe('4. theadStickyOffset and filterSortVersion watcher', () => {
		it('measures containerRef thead offsetHeight when present before falling back to sticky offset', () => {
			const items = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
			const dp = new CFlatClientDataProvider({ pageSize: 30 })
			dp.setData(items)

			const vd = useVirtualDataset({
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				theadStickyOffset: 45
			})

			// Create a fake DOM container with thead measuring 58px
			const fakeThead = document.createElement('thead')
			Object.defineProperty(fakeThead, 'offsetHeight', { value: 58, configurable: true })

			const fakeContainer = document.createElement('div')
			fakeContainer.appendChild(fakeThead)
			Object.defineProperty(fakeContainer, 'clientHeight', { value: 400, configurable: true })

			vd.containerRef.value = fakeContainer
			vd.scrollTop.value = 500 // scrolled down

			// ensureVisible for row 2 (which is above current scrollTop)
			vd.ensureVisible(2)

			// Scroll target should use the 58px measured thead height
			// rowTop = 2 * 40 = 80. scrollToIndex target = Math.max(0, 80 - 58) = 22
			expect(vd.scrollTop.value).toBe(22)
		})

		it('invalidates cache when filterSortVersion increments without deep traversal', async () => {
			const items = Array.from({ length: 15 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}`, status: i % 2 === 0 ? 'A' : 'B' }))
			const dp = new CFlatClientDataProvider({ pageSize: 5 })
			await dp.setData(items)

			const vd = useVirtualDataset({
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 40
			})

			await nextTick()
			const initialGen = (vd as any).deliveredRowsCache.value.size
			expect(initialGen).toBeGreaterThanOrEqual(1)

			// Mutate filter on provider, which increments filterSortVersion
			await dp.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { status: 'A' },
				active: true
			}, true)

			await nextTick()
			// Cache should be updated for filtered page 1
			const cache = vd.deliveredRowsCache.value
			for (const row of cache.values()) {
				expect(row.status).toBe('A')
			}
		})
	})
})
