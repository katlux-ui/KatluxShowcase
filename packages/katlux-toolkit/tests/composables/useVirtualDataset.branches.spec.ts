import { describe, it, expect, vi } from 'vitest'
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
			expect(vd.visibleItems.value).toEqual([])
			expect(vd.totalHeight.value).toBe(0)

			await vd.scrollToIndex(0)
			expect(vd.scrollTop.value).toBe(0)
			expect(vd.visibleItems.value).toEqual([])
		})
		scope.stop()
	})

	it('handles virtualScroll=true with dynamic itemHeight function, scrolling, and keyboard navigation', async () => {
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
				buffer: 2,
			} as any)

			// 25 even rows * 40 + 25 odd rows * 60 = 2500
			expect(vd.totalHeight.value).toBe(2500)
			expect(vd.visibleItems.value[0]).toEqual({ id: 1, name: 'Row 1' })
			expect(vd.visibleItems.value.length).toBeLessThan(50)

			vd.onScroll({ target: { scrollTop: 300 } } as any)
			expect(vd.scrollTop.value).toBe(300)
			expect(vd.startIndex.value).toBeGreaterThan(0)

			// Offset of index 15: 8 even rows (320) + 7 odd rows (420) = 740
			await vd.scrollToIndex(15)
			expect(vd.scrollTop.value).toBe(740)

			// Out-of-bounds indices fall back to offset 0; last valid index (49) scrolls to its offset (2440)
			await vd.scrollToIndex(-1)
			expect(vd.scrollTop.value).toBe(0)

			await vd.scrollToIndex(49)
			expect(vd.scrollTop.value).toBe(2440)

			await vd.scrollToIndex(999)
			expect(vd.scrollTop.value).toBe(0)

			// Disabling virtualScroll returns the current page rows (pageSize=20)
			virtualScroll.value = false
			expect(vd.visibleItems.value).toHaveLength(20)
			expect(vd.visibleItems.value[0]).toEqual({ id: 1, name: 'Row 1' })
			expect(vd.visibleItems.value[19]).toEqual({ id: 20, name: 'Row 20' })

			// Keyboard navigation & ensureVisible with dynamic itemHeight
			virtualScroll.value = true
			await vd.scrollToIndex(0)
			expect(vd.rawProvider).toBe(dp)

			const mkKey = (key: string) => ({ key, preventDefault: vi.fn() } as unknown as KeyboardEvent)

			const downEv = mkKey('ArrowDown')
			vd.handleKeyDown(downEv)
			expect(downEv.preventDefault).toHaveBeenCalledTimes(1)
			expect(vd.focusedIndex.value).toBe(0)

			const pageDownEv = mkKey('PageDown')
			vd.handleKeyDown(pageDownEv)
			expect(pageDownEv.preventDefault).toHaveBeenCalledTimes(1)
			expect(vd.focusedIndex.value).toBe(3)

			const endEv = mkKey('End')
			vd.handleKeyDown(endEv)
			expect(endEv.preventDefault).toHaveBeenCalledTimes(1)
			expect(vd.focusedIndex.value).toBe(49)
			expect(vd.scrollTop.value).toBe(2400)

			const homeEv = mkKey('Home')
			vd.handleKeyDown(homeEv)
			expect(homeEv.preventDefault).toHaveBeenCalledTimes(1)
			expect(vd.focusedIndex.value).toBe(0)
			expect(vd.scrollTop.value).toBe(0)

			const upEv = mkKey('ArrowUp')
			vd.handleKeyDown(upEv)
			expect(upEv.preventDefault).toHaveBeenCalledTimes(1)
			expect(vd.focusedIndex.value).toBe(0)

			const unknownEv = mkKey('UnknownKey')
			vd.handleKeyDown(unknownEv)
			expect(unknownEv.preventDefault).not.toHaveBeenCalled()
			expect(vd.focusedIndex.value).toBe(0)

			// ensureVisible scrolls down to reveal row 40 (top=2000, bottom=2040 -> 2040 - 200 = 1840)
			vd.ensureVisible(40)
			expect(vd.scrollTop.value).toBe(1840)

			// ensureVisible scrolls back up to reveal row 0
			vd.ensureVisible(0)
			expect(vd.scrollTop.value).toBe(0)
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
			expect(vd.totalHeight.value).toBe(1200)

			const mkKey = (key: string) => ({ key, preventDefault: vi.fn() } as unknown as KeyboardEvent)

			const downEv = mkKey('ArrowDown')
			vd.handleKeyDown(downEv)
			expect(downEv.preventDefault).toHaveBeenCalledTimes(1)
			expect(vd.focusedIndex.value).toBe(0)

			// pageStep = floor(160 / 40) = 4
			const pageDownEv = mkKey('PageDown')
			vd.handleKeyDown(pageDownEv)
			expect(pageDownEv.preventDefault).toHaveBeenCalledTimes(1)
			expect(vd.focusedIndex.value).toBe(4)
			// row 4 bottom = 200 > viewport 160 -> scrollTop = 40
			expect(vd.scrollTop.value).toBe(40)

			const pageUpEv = mkKey('PageUp')
			vd.handleKeyDown(pageUpEv)
			expect(pageUpEv.preventDefault).toHaveBeenCalledTimes(1)
			expect(vd.focusedIndex.value).toBe(0)
			expect(vd.scrollTop.value).toBe(0)

			const endEv = mkKey('End')
			vd.handleKeyDown(endEv)
			expect(endEv.preventDefault).toHaveBeenCalledTimes(1)
			expect(vd.focusedIndex.value).toBe(29)
			// scrollToIndex(29, 'auto', 40) -> 29*40 - 40 = 1120
			expect(vd.scrollTop.value).toBe(1120)

			const homeEv = mkKey('Home')
			vd.handleKeyDown(homeEv)
			expect(homeEv.preventDefault).toHaveBeenCalledTimes(1)
			expect(vd.focusedIndex.value).toBe(0)
			expect(vd.scrollTop.value).toBe(0)

			// row 25 bottom = 26 * 40 = 1040 -> 1040 - 160 = 880
			vd.ensureVisible(25)
			expect(vd.scrollTop.value).toBe(880)

			vd.ensureVisible(0)
			expect(vd.scrollTop.value).toBe(0)
		})
		scope.stop()
	})
})
