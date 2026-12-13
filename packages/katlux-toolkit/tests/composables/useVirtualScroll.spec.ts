import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useVirtualScroll } from '#toolkit/composables/useVirtualScroll'

describe('useVirtualScroll Composable Unit Tests', () => {
	it('returns full items and zero spacers when virtualScroll is false', () => {
		const items = ref(Array.from({ length: 100 }, (_, i) => ({ id: i, label: `Item ${i}` })))
		const { visibleItems, startIndex, endIndex, topSpacerHeight, bottomSpacerHeight } = useVirtualScroll({
			items,
			itemHeight: 40,
			containerHeight: 400,
			virtualScroll: false
		})

		expect(visibleItems.value.length).toBe(100)
		expect(startIndex.value).toBe(0)
		expect(endIndex.value).toBe(100)
		expect(topSpacerHeight.value).toBe(0)
		expect(bottomSpacerHeight.value).toBe(0)
	})

	it('windows items and computes top/bottom spacers when virtualScroll is true', () => {
		const items = ref(Array.from({ length: 1000 }, (_, i) => ({ id: i, label: `Item ${i}` })))
		const { visibleItems, startIndex, endIndex, topSpacerHeight, bottomSpacerHeight, totalHeight, onScroll, scrollTop } = useVirtualScroll({
			items,
			itemHeight: 50,
			containerHeight: 500, // 10 items in viewport
			buffer: 5,
			virtualScroll: true
		})

		// At scrollTop = 0:
		// startRowIndex = 0
		// visibleRowsCount = 10 + 2*5 + 1 = 21
		// endRowIndex = 21
		expect(startIndex.value).toBe(0)
		expect(endIndex.value).toBe(21)
		expect(visibleItems.value.length).toBe(21)
		expect(topSpacerHeight.value).toBe(0)
		expect(bottomSpacerHeight.value).toBe((1000 - 21) * 50)
		expect(totalHeight.value).toBe(1000 * 50)

		// Simulate scroll to 1000px (item index 20)
		onScroll({
			target: {
				scrollTop: 1000,
				clientHeight: 500,
				scrollHeight: 50000
			}
		} as any)

		expect(scrollTop.value).toBe(1000)
		// rawRow = 1000 / 50 = 20
		// startRowIndex = max(0, 20 - 5) = 15
		// endRowIndex = min(1000, 15 + 21) = 36
		expect(startIndex.value).toBe(15)
		expect(endIndex.value).toBe(36)
		expect(visibleItems.value.length).toBe(21)
		expect(topSpacerHeight.value).toBe(15 * 50)
		expect(bottomSpacerHeight.value).toBe((1000 - 36) * 50)
	})

	it('supports multi-column grid virtualization', () => {
		const items = ref(Array.from({ length: 100 }, (_, i) => ({ id: i, name: `Card ${i}` })))
		const { visibleItems, startIndex, endIndex, topSpacerHeight, bottomSpacerHeight } = useVirtualScroll({
			items,
			itemHeight: 200,
			containerHeight: 600, // 3 rows in view
			columns: 4, // 4 items per row
			buffer: 2,
			virtualScroll: true
		})

		// Total rows: 100 / 4 = 25 rows
		// Initial row start: 0, visible rows: 3 + 2*2 + 1 = 8 rows
		// 8 rows * 4 columns = 32 items
		expect(startIndex.value).toBe(0)
		expect(endIndex.value).toBe(32)
		expect(visibleItems.value.length).toBe(32)
		expect(topSpacerHeight.value).toBe(0)
		expect(bottomSpacerHeight.value).toBe((25 - 8) * 200)
	})

	it('triggers onThresholdReach when scroll approaches bottom', () => {
		const items = ref(Array.from({ length: 50 }, (_, i) => ({ id: i })))
		const onThresholdReach = vi.fn()
		const { onScroll } = useVirtualScroll({
			items,
			itemHeight: 40,
			containerHeight: 400,
			scrollThreshold: 100,
			onThresholdReach,
			virtualScroll: true
		})

		// Scroll to near bottom: scrollHeight=2000, clientHeight=400, scrollTop=1550 -> distanceToBottom=50 <= 100
		onScroll({
			target: {
				scrollTop: 1550,
				clientHeight: 400,
				scrollHeight: 2000
			}
		} as any)

		expect(onThresholdReach).toHaveBeenCalledTimes(1)
	})

	it('exposes CSS custom properties without requiring inline styles', () => {
		const items = ref(Array.from({ length: 10 }, (_, i) => ({ id: i })))
		const { containerCssVars } = useVirtualScroll({
			items,
			itemHeight: 45,
			virtualScroll: true
		})

		expect(containerCssVars.value['--virtual-spacer-top']).toBeDefined()
		expect(containerCssVars.value['--virtual-spacer-bottom']).toBeDefined()
		expect(containerCssVars.value['--virtual-total-height']).toBe('450px')
		expect(containerCssVars.value['--virtual-item-height']).toBe('45px')
	})

	it('scrolls to index accurately', () => {
		const items = ref(Array.from({ length: 100 }, (_, i) => ({ id: i })))
		const { scrollToIndex, scrollTop, containerRef } = useVirtualScroll({
			items,
			itemHeight: 50,
			virtualScroll: true
		})

		const scrollToMock = vi.fn()
		containerRef.value = {
			scrollTo: scrollToMock
		} as any

		scrollToIndex(30)
		expect(scrollTop.value).toBe(1500)
		expect(scrollToMock).toHaveBeenCalledWith({ top: 1500, behavior: 'auto' })
	})

	it('supports totalCount and getItem resolver without needing pre-allocated items array', () => {
		const totalCount = ref(5000)
		const getItem = vi.fn((idx: number) => ({ id: idx + 1, name: `Record ${idx + 1}` }))

		const { totalHeight, visibleItems, topSpacerHeight, bottomSpacerHeight, startIndex, endIndex } = useVirtualScroll({
			totalCount,
			getItem,
			itemHeight: 40,
			containerHeight: 400,
			buffer: 2,
			virtualScroll: true
		})

		expect(totalHeight.value).toBe(5000 * 40)
		expect(startIndex.value).toBe(0)
		// 400px / 40px = 10 rows in view + (2 * 2 buffer) + 1 = 15 visible rows
		expect(endIndex.value).toBe(15)
		expect(visibleItems.value.length).toBe(15)
		expect(visibleItems.value[0]).toEqual({ id: 1, name: 'Record 1' })
		expect(visibleItems.value[14]).toEqual({ id: 15, name: 'Record 15' })
		expect(getItem).toHaveBeenCalledWith(0)
		expect(getItem).toHaveBeenCalledWith(14)
		expect(topSpacerHeight.value).toBe(0)
		expect(bottomSpacerHeight.value).toBe((5000 - 15) * 40)
	})
})
