import { ref, type Ref } from 'vue'
import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataResult, TPageDataHandler, IDataFilter, IDataSort, IDataProviderOptions } from '../types'

export class CServerSideDataProvider extends ADataProvider {

	pageDataHandler: Ref<TPageDataHandler> = ref((currentPage: number, pageSize: number, filter: IDataFilter, sortList: IDataSort[]): IDataResult | Promise<IDataResult> => {
		return {
			rows: [],
			rowCount: 0
		};
	})
	contextKey: Ref<string> = ref("")
	initialLoad: Ref<boolean> = ref(true)

	constructor(options?: IDataProviderOptions) {
		super(options)
	}

	setContextKey(key: string) {
		this.contextKey.value = key
	}

	async setPageDataHandler(handler: TPageDataHandler) {
		this.pageDataHandler.value = handler
		await this.loadPageData()
	}

	async loadPageData(): Promise<void> {

		// Skip if no handler is set
		if (!this.pageDataHandler.value) return;

		// Skip server-side execution only if SSR is explicitly disabled AND we're on server
		// This prevents the function from running on server when SSR is off
		if (import.meta.server && !this.SSR.value) return;

		// Skip client-side execution during initial load if SSR is disabled
		// This ensures consistent empty state with server for proper hydration
		if (import.meta.client && !this.SSR.value && this.initialLoad.value) return;

		const fetcher = async () => await this.pageDataHandler.value(this.currentPage.value, this.pageSize.value, this.filter.value as IDataFilter, this.sortList.value as IDataSort[])
		const key = `${this.contextKey.value}-${this.currentPage.value}-${this.pageSize.value}-${JSON.stringify(this.filter.value)}-${JSON.stringify(this.sortList.value)}`

		// On client during initial load with SSR enabled, check if we have hydrated data first
		// Skip this check if SSR is disabled to prevent hydration mismatch
		// This prevents hydration mismatch (server rendered table, client would render div if loading=true)
		if (this.SSR.value && this.contextKey.value && this.initialLoad.value) {
			const { data } = useNuxtData(key)
			if (data.value) {
				const result = data.value as IDataResult
				this.pageData.value = result.rows
				this.rowCount.value = result.rowCount
				this.initialLoad.value = false
				this.loading.value = false
				return
			}
		}

		// Only set loading=true if we're actually going to fetch (no cached data available)
		this.loading.value = true

		if (import.meta.server && this.contextKey.value) {
			const { data } = await useAsyncData(key, fetcher)
			if (data.value) {
				const result = data.value as IDataResult
				this.pageData.value = result.rows
				this.rowCount.value = result.rowCount
				this.initialLoad.value = false
				this.loading.value = false
				return
			}
		}

		const returnedData: IDataResult = await Promise.resolve(fetcher())
		this.pageData.value = returnedData.rows
		this.rowCount.value = returnedData.rowCount
		this.initialLoad.value = false
		this.loading.value = false

	}

}
