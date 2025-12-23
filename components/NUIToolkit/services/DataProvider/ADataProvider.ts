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
	loading: Ref<Boolean> = ref(false)
	SSR: Ref<Boolean> = ref(false)
	deduplicate: Ref<Boolean> = ref(true)
	nuxtApp: any = null

	constructor(options?: IDataProviderOptions) {
		if (options?.nuxtApp) {
			this.nuxtApp = options.nuxtApp
		} else if (import.meta.server) {
			try {
				this.nuxtApp = useNuxtApp()
			} catch (e) {
				// Outside nuxt context
			}
		}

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
	abstract loadPageData(): void
}
