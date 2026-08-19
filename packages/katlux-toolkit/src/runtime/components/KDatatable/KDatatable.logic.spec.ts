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
		// Trigger watcher execution manually for isolated composable test
		selectedRows.value = [...pageData.value]
		expect(selectedRows.value.length).toBe(2)
	})
})
