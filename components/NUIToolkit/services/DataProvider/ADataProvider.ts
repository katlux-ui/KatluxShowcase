import { ref, type Ref } from 'vue'
import type { TDataRow, IDataFilter, IDataSort, IDataResult, IDatatableAction, IDataProviderOptions } from '../types'
import { useDebounce } from '~/components/NUIToolkit/composables/useDebounce'

// DataProvider abstract class
export abstract class ADataProvider {
	filter: Ref<IDataFilter | null> = ref(null)
	sortList: Ref<IDataSort[]> = ref([])
	currentPage: Ref<number> = ref(1)
	pageSize: Ref<number> = ref(10)
	pageData: Ref<TDataRow[]> = ref([])
	rowCount: Ref<number> = ref(0)
	rowActions: Ref<Array<IDatatableAction>> = ref([])
	bulkActions: Ref<Array<IDatatableAction>> = ref([])
	selectedRows: Record<string, any> = ref([])
	selectAll: Ref<Boolean> = ref(false)

	loading: Ref<Boolean> = ref(false)
	SSR: Ref<Boolean> = ref(false)
	deduplicate: Ref<Boolean> = ref(true)

	constructor(options?: IDataProviderOptions) {
		if (options?.filter) {
			this.filter.value = options.filter
		}
		if (options?.sortList) {
			this.sortList.value = options.sortList
		}
		if (options?.pageSize) {
			this.pageSize.value = options.pageSize
		}
		if (options?.currentPage) {
			this.currentPage.value = options.currentPage
		}
		if (options?.rowActions) {
			this.rowActions.value = options.rowActions
		}
		if (options?.bulkActions) {
			this.bulkActions.value = options.bulkActions
		}
		if (options?.SSR) {
			this.SSR.value = options.SSR
		}
		if (options?.deduplicate !== undefined) {
			this.deduplicate.value = options.deduplicate
		}



		// Watch for changes in currentPage and pageSize to automatically reload data
		watch(this.currentPage, () => {
			this.loadPageData()
		})

		watch(this.pageSize, () => {
			this.currentPage.value = 1
			this.loadPageData()
		})

		watch(this.selectAll, () => {
			if (this.selectAll.value == false) {
				this.selectedRows.value = []
			} else {
				const selected = []
				const data = this.pageData.value || []
				for (const rowIndex in data) {
					const row = data[rowIndex]
					selected.push(row)
				}
				this.selectedRows.value = selected
			}

		})
		watch(this.filter, useDebounce(() => {
			this.currentPage.value = 1
			this.loadPageData()
		}, 300))
		watch(this.sortList, () => {
			this.currentPage.value = 1
			this.loadPageData()
		})
	}
	setFilter(filter: IDataFilter | null) {
		this.filter.value = filter
	}
	setSortList(sortList: IDataSort[]) {
		this.sortList.value = sortList
	}
	setCurrentPage(currentPage: number) {
		this.currentPage.value = currentPage
	}
	setPageSize(pageSize: number) {
		this.pageSize.value = pageSize
	}
	setSelectedRows(selectedRows: Record<string, any>) {
		this.selectedRows.value = selectedRows
	}
	setSelectAll(selectAll: boolean) {
		this.selectAll.value = selectAll
	}
	setRowActions(actions: Array<IDatatableAction>) {
		this.rowActions.value = actions
		return this
	}
	setBulkActions(actions: Array<IDatatableAction>) {
		this.bulkActions.value = actions
		return this
	}
	abstract loadPageData(): void
}
