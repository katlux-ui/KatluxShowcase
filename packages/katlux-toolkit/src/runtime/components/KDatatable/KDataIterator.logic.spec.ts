import { describe, it, expect, vi } from 'vitest'
import { reactive, ref } from 'vue'
import { useKDataIteratorLogic } from './KDataIterator.logic'

describe('useKDataIteratorLogic Edge Case Unit Tests', () => {
	it('syncs itemsPerPage and page props with dataProvider methods', async () => {
		const setPageSizeMock = vi.fn()
		const setCurrentPageMock = vi.fn()

		const mockProvider = {
			pageData: ref([]),
			selectedRows: ref([]),
			selectAll: ref(false),
			pageSize: ref(10),
			currentPage: ref(1),
			setPageSize: setPageSizeMock,
			setCurrentPage: setCurrentPageMock,
		} as any

		const props = reactive({
			dataProvider: mockProvider,
			itemsPerPage: 10,
			page: 1,
		})

		useKDataIteratorLogic(props)

		props.itemsPerPage = 25
		props.page = 3

		// Wait for watchers
		await new Promise(r => setTimeout(r, 20))

		expect(setPageSizeMock).toHaveBeenCalledWith(25)
		expect(setCurrentPageMock).toHaveBeenCalledWith(3)
	})
})
