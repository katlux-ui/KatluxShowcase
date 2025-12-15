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

		if (!this.pageDataHandler.value || (!this.SSR.value && import.meta.server)) return;
		this.loading.value = true

		const fetcher = async () => await this.pageDataHandler.value(this.currentPage.value, this.pageSize.value, this.filter.value as IDataFilter, this.sortList.value as IDataSort[])
		const key = `${this.contextKey.value}-${this.currentPage.value}-${this.pageSize.value}-${JSON.stringify(this.filter.value)}-${JSON.stringify(this.sortList.value)}`

		// Check for existing data from SSR payload first
		if (this.contextKey.value && this.initialLoad.value) {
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

		// SSR: use useAsyncData when SSR is enabled (works on both server and client)
		// On server: fetches data during SSR
		// On client: uses data from SSR payload or fetches if needed
		if (this.SSR.value && this.contextKey.value) {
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

		// For non-SSR client-side, handle asynchronously without blocking
		if (!this.SSR.value) {
			// Call fetcher and handle promise asynchronously
			fetcher().then((returnedData) => {
				this.pageData.value = returnedData.rows
				this.rowCount.value = returnedData.rowCount
				this.initialLoad.value = false
				this.loading.value = false
			}).catch(() => {
				this.initialLoad.value = false
				this.loading.value = false
			})
			return
		}

		// SSR client-side or fallback: await the request
		const returnedData: IDataResult = await fetcher()
		this.pageData.value = returnedData.rows
		this.rowCount.value = returnedData.rowCount
		this.initialLoad.value = false
		this.loading.value = false

	}

}
