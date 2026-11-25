import { describe, it, expect } from 'vitest'
import { ref, effectScope } from 'vue'
import { useVirtualDataset } from '../../src/runtime/composables/useVirtualDataset'
import { CFlatClientDataProvider } from '@katlux/providers'

describe('useVirtualDataset — branch coverage', () => {
	it('handles null/undefined dataProvider and virtualScroll=false', async () => {
		const scope = effectScope()
		await scope.run(async () => {
			const dpRef = ref<any>(null)
			const vd = useVirtualDataset({
				dataProvider: dpRef,
				virtualScroll: false,
				itemHeight: 40,
				viewportHeight: 200,
			})

			expect(vd.visibleItems.value).toEqual([])
			expect(vd.totalHeight.value).toBe(0)
			vd.onScroll({ target: { scrollTop: 100 } } as any)
			await vd.scrollToIndex(0)
		})
		scope.stop()
	})

	it('handles virtualScroll=true with dynamic itemHeight function and scrolling', async () => {
		const dp = new CFlatClientDataProvider({ idKey: 'id', pageSize: 20 })
		await dp.setData(
			Array.from({ length: 50 }, (_, i) => ({
				id: i + 1,
				name: `Row ${i + 1}`,
			}))
		)

		const scope = effectScope()
		await scope.run(async () => {
			const virtualScroll = ref(true)
			const viewportHeight = ref(200)
			const vd = useVirtualDataset({
				dataProvider: dp,
				virtualScroll,
				itemHeight: (_item: any, index: number) => (index % 2 === 0 ? 40 : 60),
				viewportHeight,
				overscan: 2,
			} as any)

			expect(vd.totalHeight.value).toBeGreaterThan(0)
			expect(vd.visibleItems.value.length).toBeGreaterThan(0)

			vd.onScroll({ target: { scrollTop: 300 } } as any)
			expect(vd.scrollTop.value).toBe(300)

			await vd.scrollToIndex(15)
			await vd.scrollToIndex(-1)
			await vd.scrollToIndex(999)

			virtualScroll.value = false
			expect(vd.visibleItems.value.length).toBe(20)

			// Keyboard navigation & ensureVisible with dynamic itemHeight
			virtualScroll.value = true
			expect(vd.rawProvider).toBe(dp)
			const mkKey = (key: string) => ({ key, preventDefault: () => {} } as unknown as KeyboardEvent)
			vd.handleKeyDown(mkKey('ArrowDown'))
			vd.handleKeyDown(mkKey('PageDown'))
			vd.handleKeyDown(mkKey('End'))
			vd.handleKeyDown(mkKey('Home'))
			vd.handleKeyDown(mkKey('ArrowUp'))
			vd.handleKeyDown(mkKey('UnknownKey'))
			vd.ensureVisible(40)
			vd.ensureVisible(0)
		})
		scope.stop()
	})

	it('handles handleKeyDown and ensureVisible with fixed itemHeight', async () => {
		const dp = new CFlatClientDataProvider({ idKey: 'id', pageSize: 20 })
		await dp.setData(Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` })))

		const scope = effectScope()
		await scope.run(async () => {
			const vd = useVirtualDataset({
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 160,
			})
			const mkKey = (key: string) => ({ key, preventDefault: () => {} } as unknown as KeyboardEvent)
			vd.handleKeyDown(mkKey('ArrowDown'))
			vd.handleKeyDown(mkKey('PageDown'))
			vd.handleKeyDown(mkKey('PageUp'))
			vd.handleKeyDown(mkKey('End'))
			vd.handleKeyDown(mkKey('Home'))
			vd.ensureVisible(25)
			vd.ensureVisible(0)
		})
		scope.stop()
	})
})
