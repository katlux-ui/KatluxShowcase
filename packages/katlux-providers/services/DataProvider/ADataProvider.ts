import { ref, type Ref } from 'vue'
import type { TDataRow, IDataFilter, IDataSort, IDataResult, IUIDatatableAction, IDataProviderOptions } from '../types'
import { useDebounce } from '@katlux/toolkit/composables/useDebounce'

// Note: In an isomorphic package, we must handle Nuxt auto-imports carefully. 
// Standard Vue ref and watch are explicitly imported.
import { watch } from 'vue'
const APP_MODULE = '#app';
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
	urlPageParam: Ref<string> = ref('')
	selectedRows: Ref<any[]> = ref([])
	selectAll: Ref<boolean> = ref(false)

	constructor(options?: IDataProviderOptions) {
		if (options?.nuxtApp) {
			this.nuxtApp = options.nuxtApp
		} else if (import.meta.server) {
			try {
				import(/* @vite-ignore */ APP_MODULE).then(appModule => {
					this.nuxtApp = appModule.useNuxtApp()
				}).catch(() => { })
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

		// URL-based pagination: read initial page from URL
		if (options?.urlPageParam) {
			this.urlPageParam.value = options.urlPageParam
			try {
				import(/* @vite-ignore */ APP_MODULE).then(appModule => {
					const route = appModule.useRoute()
					const pageFromUrl = route.query[options.urlPageParam!]
					if (pageFromUrl) {
						const parsedPage = parseInt(pageFromUrl as string, 10)
						if (!isNaN(parsedPage) && parsedPage > 0) {
							this.currentPage.value = parsedPage
						}
					}
				}).catch(() => { })
			} catch (e) {
				// useRoute not available (outside Vue context)
			}
		}

		// Watch for changes in currentPage and pageSize to automatically reload data
		watch(this.currentPage, (newPage) => {
			this.loadPageData()

			// URL-based pagination: update URL when page changes (client-side only)
			if (import.meta.client && this.urlPageParam.value) {
				try {
					import(/* @vite-ignore */ APP_MODULE).then(appModule => {
						const router = appModule.useRouter()
						const currentQuery = { ...router.currentRoute.value.query }
						if (newPage === 1) {
							delete currentQuery[this.urlPageParam.value]
						} else {
							currentQuery[this.urlPageParam.value] = String(newPage)
						}
						router.replace({ query: currentQuery })
					}).catch(() => { })
				} catch (e) {
					// useRouter not available
				}
			}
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
