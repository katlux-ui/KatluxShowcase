import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useKDatatableLogic } from './KDatatable.logic'

describe('useKDatatableLogic Unit Tests', () => {
	it('syncs selectAll state with selectedRows', async () => {
		const pageData = ref([{ id: 1, name: 'Row 1' }, { id: 2, name: 'Row 2' }])
		const selectedRows = ref<any[]>([])
		const selectAll = ref(false)

		const mockProvider = {
			pageData,
			selectedRows,
			selectAll,
		} as any

		useKDatatableLogic({ dataProvider: mockProvider })

		expect(selectedRows.value.length).toBe(0)

		// Toggle selectAll
		selectAll.value = true
		await new Promise(r => setTimeout(r, 10))
		expect(selectedRows.value.length).toBe(2)

		// Page change: new page items are not selected, selectAll must update to false
		pageData.value = [{ id: 3, name: 'Row 3' }, { id: 4, name: 'Row 4' }]
		await new Promise(r => setTimeout(r, 10))
		expect(selectAll.value).toBe(false)
		// Selected rows from previous page are preserved
		expect(selectedRows.value.map(r => r.id)).toEqual([1, 2])
	})

	it('getRowKey extracts id, custom idKey, or fallback index', () => {
		const mockProvider = {
			pageData: ref([]),
			selectedRows: ref([]),
			selectAll: ref(false),
			idKey: 'customKey'
		} as any

		const { getRowKey } = useKDatatableLogic({ dataProvider: mockProvider })

		expect(getRowKey({ customKey: 'ABC' }, 0)).toBe('ABC')
		expect(getRowKey({ id: 99 }, 1)).toBe(99)
		expect(getRowKey({ _id: 'mongo123' }, 2)).toBe('mongo123')
		expect(getRowKey({}, 3)).toBe(3)
	})

	it('tracks reactivity with real CFlatClientDataProvider', async () => {
		const { CFlatClientDataProvider } = await import('@katlux/providers')
		const { computed } = await import('vue')
		const provider = new CFlatClientDataProvider()
		provider.setData([{ id: 1, name: 'Item 1' }])

		const { selectedRows } = useKDatatableLogic({ dataProvider: provider })
		const templateProps = computed(() => ({ selectedRows: selectedRows.value }))

		expect(templateProps.value.selectedRows).toEqual([])

		selectedRows.value = [{ id: 1, name: 'Item 1' }]
		expect(templateProps.value.selectedRows).toEqual([{ id: 1, name: 'Item 1' }])
	})
})
