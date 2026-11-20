import { describe, it, expect, vi } from 'vitest'
import { ref, nextTick } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useVirtualDataset } from './useVirtualDataset'

describe('useVirtualDataset branch coverage', () => {
	const makeProvider = (count = 30) => {
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` })))
		return dp
	}

	it('handles virtualScroll keyboard navigation (ArrowDown, ArrowUp, Home, End, PageDown, PageUp) and dynamic itemHeight', () => {
		const dp = makeProvider(25)
		const vd = useVirtualDataset({
			dataProvider: dp,
			virtualScroll: true,
			itemHeight: () => 40,
			viewportHeight: 200
		})

		expect(vd.datasetItems.value).toHaveLength(25)
		expect(vd.dpFields.value).toEqual(['id', 'name'])

		const makeKey = (key: string) => ({ key, preventDefault: vi.fn() }) as unknown as KeyboardEvent
		vd.handleKeyDown(makeKey('ArrowDown'))
		expect(vd.focusedIndex.value).toBe(0)
		vd.handleKeyDown(makeKey('ArrowDown'))
		expect(vd.focusedIndex.value).toBe(1)
		vd.handleKeyDown(makeKey('PageDown'))
		expect(vd.focusedIndex.value).toBeGreaterThan(1)
		vd.handleKeyDown(makeKey('End'))
		expect(vd.focusedIndex.value).toBe(24)
		vd.handleKeyDown(makeKey('Home'))
		expect(vd.focusedIndex.value).toBe(0)
		vd.handleKeyDown(makeKey('UnknownKey'))
	})

	it('handles selection (toggleRow, handleSelectAll, isRowSelected, isAllSelected, isIndeterminate) and invalidateCache', () => {
		const dp = makeProvider(15)
		const vd = useVirtualDataset({
			dataProvider: dp,
			virtualScroll: false,
			selectAllScope: 'page'
		})

		const row1 = { id: 1, name: 'Row 1' }
		vd.toggleRow(row1)
		expect(vd.isRowSelected(row1)).toBe(true)
		expect(vd.isIndeterminate.value).toBe(true)

		vd.handleSelectAll(true)
		expect(vd.isAllSelected.value).toBe(true)
		vd.handleSelectAll(false)
		expect(vd.selectedRows.value).toEqual([])

		vd.invalidateCache()
		expect(vd.isCellEncrypted({ __encrypted: true })).toBe(true)
		expect(vd.isCellEncrypted('plain')).toBe(false)
	})

	it('handles reactive pageSize and dataProvider swaps', async () => {
		const dp1 = ref(makeProvider(10))
		const pageSize = ref(5)
		const vd = useVirtualDataset({
			dataProvider: dp1,
			pageSize,
			virtualScroll: true
		})
		expect(vd.effectivePageSize.value).toBe(5)

		pageSize.value = 8
		await nextTick()
		expect(vd.effectivePageSize.value).toBe(8)

		dp1.value = makeProvider(20)
		await nextTick()
		expect(vd.datasetItems.value).toHaveLength(20)
	})
})

