import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref, nextTick } from 'vue'
import { useVirtualScroll } from '../../packages/katlux-toolkit/src/runtime/composables/useVirtualScroll'
import { useVirtualDataset } from '../../packages/katlux-toolkit/src/runtime/composables/useVirtualDataset'
import KTree from '../../packages/katlux-toolkit/src/runtime/components/KTree/KTree.global.vue'
import {
	CFlatClientDataProvider,
	CTreeClientDataProvider
} from '@katlux/providers'

const defaultStubs = {
	KLoader: { template: '<div class="k-loader" />' },
	KIcon: { template: '<i class="k-icon" />' }
}

describe('DEBT-041: Reactive Virtual Options & KTree Virtual Consolidation', () => {
	describe('1. useVirtualScroll & useVirtualDataset MaybeRefOrGetter Reactivity', () => {
		it('reactively recalculates window and CSS vars when buffer, itemHeight, containerHeight, and scrollThreshold getters change', () => {
			const items = ref(Array.from({ length: 100 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` })))
			const buffer = ref(2)
			const itemHeight = ref<number | ((item: any, index: number) => number)>(40)
			const containerHeight = ref(200)
			const scrollThreshold = ref(50)
			const onThresholdReach = vi.fn()

			const vs = useVirtualScroll({
				items: () => items.value,
				buffer: () => buffer.value,
				itemHeight: () => itemHeight.value,
				containerHeight: () => containerHeight.value,
				scrollThreshold: () => scrollThreshold.value,
				virtualScroll: () => true,
				onThresholdReach
			})

			// viewport 200 / 40 = 5 rows + 2*2 + 1 = 10 items
			expect(vs.visibleItems.value.length).toBe(10)
			expect(vs.containerCssVars.value['--virtual-item-height']).toBe('40px')
			expect(vs.containerCssVars.value['--virtual-total-height']).toBe('4000px')

			// Reactively update buffer -> should expand visible window immediately
			buffer.value = 6
			expect(vs.visibleItems.value.length).toBe(18)

			// Reactively update itemHeight -> 50px
			itemHeight.value = 50
			expect(vs.containerCssVars.value['--virtual-item-height']).toBe('50px')
			expect(vs.containerCssVars.value['--virtual-total-height']).toBe('5000px')

			// Reactively update containerHeight -> 300px
			containerHeight.value = 300
			expect(vs.containerCssVars.value['--virtual-container-height']).toBe('300px')

			// Negative threshold check: distance = 80 > 50 -> does not fire
			vs.onScroll({ target: { scrollTop: 300, clientHeight: 300, scrollHeight: 680 } } as unknown as Event)
			expect(onThresholdReach).not.toHaveBeenCalled()

			// Positive threshold check after reactive increase: 80 <= 120 -> fires
			scrollThreshold.value = 120
			vs.onScroll({ target: { scrollTop: 300, clientHeight: 300, scrollHeight: 680 } } as unknown as Event)
			expect(onThresholdReach).toHaveBeenCalledTimes(1)
		})

		it('supports dynamic itemHeight(item, index) callback without invoking it as a 0-arg Vue getter', () => {
			const calls: any[] = []
			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			dp.setData([
				{ id: 1, height: 30, name: 'Compact' },
				{ id: 2, height: 70, name: 'Tall' },
				{ id: 3, height: 50, name: 'Medium' }
			])

			const heightFn = (item: any, index: number) => {
				calls.push({ hasItem: Boolean(item), index })
				return item ? item.height : 40
			}

			const ds = useVirtualDataset({
				dataProvider: dp,
				virtualScroll: () => true,
				itemHeight: heightFn,
				viewportHeight: () => 200
			})

			expect(ds.displayRows.value.length).toBe(3)
			expect(calls.every(c => c.hasItem)).toBe(true)
			expect(ds.topSpacerHeight.value + ds.bottomSpacerHeight.value).toBe(0)
			expect(ds.containerCssVars.value['--virtual-total-height']).toBe('150px')
		})
	})

	describe('2. KTree Virtual Consolidation with useVirtualDataset', () => {
		it('reactively updates KTree rendered window when :buffer and :itemHeight props change dynamically', async () => {
			const nodes = Array.from({ length: 100 }, (_, i) => ({
				id: i + 1,
				parentId: null,
				name: `Node ${i + 1}`
			}))
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 20,
				expandedByDefault: true
			})
			await dp.setData(nodes)

			const wrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: 40,
					viewportHeight: 200,
					buffer: 1
				},
				global: { stubs: defaultStubs }
			})

			await nextTick()
			// 200 / 40 = 5 + 2*1 + 1 = 8
			const initialNodes = wrapper.findAll('.tree-node')
			expect(initialNodes.length).toBe(8)
			expect(wrapper.find('.k-tree-virtual-container').attributes('style')).toContain('--virtual-total-height: 4000px')

			// Dynamically change buffer & itemHeight
			await wrapper.setProps({ buffer: 4, itemHeight: 25 })
			await nextTick()

			// 200 / 25 = 8 + 2*4 + 1 = 17
			const updatedNodes = wrapper.findAll('.tree-node')
			expect(updatedNodes.length).toBe(17)
			expect(wrapper.find('.k-tree-virtual-container').attributes('style')).toContain('--virtual-total-height: 2500px')
			expect(wrapper.find('.k-tree-virtual-container').attributes('style')).toContain('--virtual-item-height: 25px')
		})

		it('virtualizes paginateBy="root" trees using flattened visible row count and decrypts new windows on scroll', async () => {
			const treeData = Array.from({ length: 20 }, (_, i) => ({
				id: i + 1,
				parentId: i % 2 === 1 ? i : null,
				name: `Tree Row ${i + 1}`,
				secret: `Secret ${i + 1}`
			}))

			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 5,
				paginateBy: 'root',
				expandedByDefault: true,
				encryption: {
					enabled: true,
					key: 'ktree-virtual-secret-32-bytes!!',
					fields: ['secret'],
					decryptedCache: true
				}
			})
			await dp.setData(treeData)

			// Root count is 10, but flattened visible rows across roots+children is 20
			expect(dp.rowCount).toBe(10)
			expect(dp.allVisibleRows.length).toBe(20)

			const ds = useVirtualDataset({
				dataProvider: dp,
				virtualScroll: () => true,
				itemHeight: () => 40,
				viewportHeight: () => 160,
				buffer: () => 1
			})

			// totalHeight should use all 20 visible rows (20 * 40 = 800px), not 10 roots
			expect(ds.totalHeight.value).toBe(800)

			// Scroll down to slice [10..18]
			ds.onScroll({ target: { scrollTop: 480, clientHeight: 160, scrollHeight: 800 } } as unknown as Event)
			await new Promise(resolve => setTimeout(resolve, 60))
			await nextTick()

			expect(ds.displayRows.value.length).toBeGreaterThan(0)
			expect((ds.displayRows.value[0] as any).secret).toMatch(/^Secret \d+/)
		})
	})
})
