import { describe, it, expect, vi } from 'vitest'
import { reactive, ref, nextTick } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useKDataIteratorLogic } from './KDataIterator.logic'

describe('useKDataIteratorLogic Edge Case Unit Tests', () => {
	it('syncs pageSize and currentPage props with dataProvider methods', async () => {
		const setPageSizeMock = vi.fn()
		const setCurrentPageMock = vi.fn()

		const mockProvider = {
			pageData: [],
			selectedRows: [],
			selectAll: false,
			pageSize: 10,
			currentPage: 1,
			setPageSize: setPageSizeMock,
			setCurrentPage: setCurrentPageMock,
		} as any

		const props = reactive({
			dataProvider: mockProvider,
			pageSize: 10,
			currentPage: 1,
		})

		useKDataIteratorLogic(props)

		props.pageSize = 25
		props.currentPage = 3

		// Wait for watchers
		await new Promise(r => setTimeout(r, 20))

		expect(setPageSizeMock).toHaveBeenCalledWith(25)
		expect(setCurrentPageMock).toHaveBeenCalledWith(3)
	})

	it('manages row selection and selectAll toggle with real data provider as a boolean flag', async () => {
		const provider = new CFlatClientDataProvider({ pageSize: 5 })
		provider.setData([
			{ id: 1, name: 'Item 1' },
			{ id: 2, name: 'Item 2' },
			{ id: 3, name: 'Item 3' }
		])

		const props = reactive({
			dataProvider: provider,
			pageSize: 5,
			currentPage: 1
		})

		const { selectedRows, selectAll } = useKDataIteratorLogic(props as any)

		expect(selectedRows.value.length).toBe(0)
		expect(selectAll.value).toBe(false)

		// Toggle selectAll to true
		selectAll.value = true
		await nextTick()

		expect(selectAll.value).toBe(true)
		expect(selectedRows.value.length).toBe(0)

		// Toggle selectAll to false
		selectAll.value = false
		await nextTick()

		expect(selectAll.value).toBe(false)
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
			currentPage: 1,
			pageSize: 2
		}, emitFn as any)

		setCurrentPage(2)
		await new Promise(r => setTimeout(r, 10))
		expect(emitFn).toHaveBeenCalledWith('update:currentPage', 2)
		expect(emitFn).not.toHaveBeenCalledWith('update:page', 2)
		expect(emitFn).not.toHaveBeenCalledWith('page-change', 2)

		setPageSize(4)
		await new Promise(r => setTimeout(r, 10))
		expect(emitFn).toHaveBeenCalledWith('update:pageSize', 4)
		expect(emitFn).not.toHaveBeenCalledWith('update:itemsPerPage', 4)
	})
})

