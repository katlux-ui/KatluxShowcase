import { describe, it, expect, vi } from 'vitest'
import { reactive, ref, nextTick } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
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

	it('manages row selection and selectAll toggle with real data provider', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 5 })
		provider.setData([
			{ id: 1, name: 'Item 1' },
			{ id: 2, name: 'Item 2' },
			{ id: 3, name: 'Item 3' }
		])

		const props = reactive({
			dataProvider: provider,
			itemsPerPage: 5,
			page: 1
		})

		const { selectedRows, selectAll } = useKDataIteratorLogic(props as any)

		expect(selectedRows.value.length).toBe(0)
		expect(selectAll.value).toBe(false)

		// Toggle selectAll to true
		selectAll.value = true
		await nextTick()

		expect(selectedRows.value.length).toBe(3)
		expect(selectedRows.value[0].id).toBe(1)
		expect(selectedRows.value[1].id).toBe(2)
		expect(selectedRows.value[2].id).toBe(3)

		// Toggle selectAll to false
		selectAll.value = false
		await nextTick()

		expect(selectedRows.value.length).toBe(0)
	})

	it('emits two-way update events when page or pageSize changes', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 2 })
		provider.setData([
			{ id: 1, name: 'Item 1' },
			{ id: 2, name: 'Item 2' },
			{ id: 3, name: 'Item 3' }
		])

		const emitFn = vi.fn()
		const { setCurrentPage, setPageSize } = useKDataIteratorLogic({
			dataProvider: provider,
			page: 1,
			itemsPerPage: 2
		}, emitFn as any)

		setCurrentPage(2)
		await new Promise(r => setTimeout(r, 10))
		expect(emitFn).toHaveBeenCalledWith('update:page', 2)
		expect(emitFn).toHaveBeenCalledWith('update:currentPage', 2)

		setPageSize(4)
		await new Promise(r => setTimeout(r, 10))
		expect(emitFn).toHaveBeenCalledWith('update:itemsPerPage', 4)
	})
})

