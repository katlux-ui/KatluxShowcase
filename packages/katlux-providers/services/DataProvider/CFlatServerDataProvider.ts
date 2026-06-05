import { ref, type Ref } from 'vue'
import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataResult, TPageDataHandler, IDataFilter, IDataSort, IDataProviderOptions } from '../types'
import { getNuxtData, getAsyncData, onNuxtReadyCallback } from '@katlux/providers/nuxtAppCompat'

export class CFlatServerDataProvider extends ADataProvider {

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

	async loadPageData(options?: { disableCache?: boolean }): Promise<void> {


		if (!this.pageDataHandler.value || (!this.SSR.value && import.meta.server)) return;

		// Stable key generation for Nuxt hydration
		const stableStringify = (val: any) => JSON.stringify(val === undefined ? "" : val)
		const key = [
			this.contextKey.value,
			this.currentPage.value,
			this.pageSize.value,
			stableStringify(this.filter.value),
			stableStringify(this.sortList.value)
		].join('-')

		const fetcher = async () => await this.pageDataHandler.value(this.currentPage.value, this.pageSize.value, this.filter.value as IDataFilter, this.sortList.value as IDataSort[], options)


		// Check for existing data from SSR payload first (Only if SSR is enabled)
		// Skip if disableCache is true
		if (!options?.disableCache && this.SSR.value && this.contextKey.value && this.initialLoad.value) {
			const { data } = getNuxtData(key, this.nuxtApp)
			if (data.value) {
				const result = data.value as IDataResult
				this.pageData.value = result.rows
				this.rowCount.value = result.rowCount
				this.initialLoad.value = false
				this.loading.value = false
				return
			}
		}

		// SSR: use getAsyncData when SSR is enabled (works on both server and client)
		if (this.SSR.value && this.contextKey.value) {
			this.loading.value = true
			const { data } = await getAsyncData<IDataResult>(key, fetcher, this.nuxtApp)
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
		// This avoids hydration mismatches on initial load
		if (!this.SSR.value) {
			onNuxtReadyCallback(() => {
				this.loading.value = true
				fetcher().then((returnedData) => {
					this.pageData.value = returnedData.rows
					this.rowCount.value = returnedData.rowCount
					this.initialLoad.value = false
					this.loading.value = false
				}).catch(() => {
					this.initialLoad.value = false
					this.loading.value = false
				})
			})
			return
		}

		// SSR client-side or fallback: await the request
		this.loading.value = true
		const returnedData: IDataResult = await fetcher()
		this.pageData.value = returnedData.rows
		this.rowCount.value = returnedData.rowCount
		this.initialLoad.value = false
		this.loading.value = false

	}

}
