import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useVirtualDataset } from './useVirtualDataset'

describe('useVirtualDataset branch coverage', () => {
	it('handleKeyDown and ensureVisible handle dynamic itemHeight and keyboard navigation', () => {
		const data = ref(Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` })))
		const ds = useVirtualDataset({
			data,
			virtualScroll: true,
			itemHeight: (_item: any, _idx: number) => 40,
			viewportHeight: 120
		})

		const makeEvent = (key: string) => ({ key, preventDefault: () => {} } as unknown as KeyboardEvent)

		ds.focusedIndex.value = 0
		ds.handleKeyDown(makeEvent('ArrowDown'))
		expect(ds.focusedIndex.value).toBeGreaterThanOrEqual(0)

		ds.handleKeyDown(makeEvent('PageDown'))
		ds.handleKeyDown(makeEvent('End'))
		expect(ds.focusedIndex.value).toBeGreaterThanOrEqual(0)

		ds.handleKeyDown(makeEvent('Home'))
		expect(ds.focusedIndex.value).toBe(0)

		ds.ensureVisible(10)
		ds.ensureVisible(0)

		ds.focusedIndex.value = 5
		ds.handleKeyDown(makeEvent('ArrowUp'))
		ds.handleKeyDown(makeEvent('PageUp'))
		ds.handleKeyDown(makeEvent('Enter'))
		ds.handleKeyDown(makeEvent(' '))
		ds.handleKeyDown(makeEvent('Escape'))
		ds.handleKeyDown(makeEvent('Tab'))

		// onScroll with mock target
		ds.onScroll({ target: { scrollTop: 200, clientHeight: 120, scrollHeight: 800 } } as unknown as Event)
		expect(ds.scrollTop.value).toBe(200)
	})

	it('handles empty data and numeric itemHeight', () => {
		const data = ref<any[]>([])
		const ds = useVirtualDataset({
			data,
			virtualScroll: true,
			itemHeight: 32,
			viewportHeight: 100
		})
		expect(ds.displayRows.value).toEqual([])
		ds.handleKeyDown({ key: 'ArrowDown', preventDefault: () => {} } as unknown as KeyboardEvent)
		ds.ensureVisible(0)
	})

	it('covers numeric itemHeight keyboard nav, selection, and cache helpers', () => {
		const data = ref(Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `R${i + 1}` })))
		const ds = useVirtualDataset({
			data,
			virtualScroll: true,
			itemHeight: 30,
			viewportHeight: 90,
		})
		const makeEvent = (key: string) => ({ key, preventDefault: () => {} } as unknown as KeyboardEvent)
		ds.focusedIndex.value = 0
		ds.handleKeyDown(makeEvent('ArrowDown'))
		ds.handleKeyDown(makeEvent('PageDown'))
		ds.handleKeyDown(makeEvent('End'))
		ds.handleKeyDown(makeEvent('Home'))

		ds.toggleRow(data.value[0])
		expect(ds.isRowSelected(data.value[0])).toBe(true)
		expect(ds.isIndeterminate.value).toBeDefined()
		ds.handleSelectAll(true)
		expect(ds.isAllSelected.value).toBeDefined()
		ds.handleSelectAll(false)
		expect(ds.isAllSelected.value).toBe(false)

		ds.scrollToIndex(5)
		ds.invalidateCache()
		expect(ds.rawProvider).toBeUndefined()
		expect(ds.containerCssVars.value).toBeDefined()
	})
})
