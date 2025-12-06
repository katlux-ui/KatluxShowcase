import { ref, type Ref } from 'vue'
import type { IDataResult, IDataFilter, IDataSort, IDataProviderOptions } from './types'
import { CClientSideDataProvider } from './CClientSideDataProvider';
import { AAPIDataProvider } from './AAPIDataProvider';

export class CAPIClientSideDataProvider extends CClientSideDataProvider implements AAPIDataProvider {

	apiUrl: Ref<string> = ref("")
	contextKey: Ref<string> = ref("")
	initialLoad: Ref<boolean> = ref(true)
	constructor(options?: IDataProviderOptions) {
		super(options)
	}
	setContextKey(key: string) {
		this.contextKey.value = key
	}
	override async refreshData(): Promise<void> {
		if (!this.SSR.value && import.meta.server) return;

		const fetcher = async (): Promise<IDataResult> => {
			return await $fetch<IDataResult>(this.apiUrl.value)
		}
		const key = `${this.contextKey.value}`

		if (this.contextKey.value && this.initialLoad.value) {
			const { data } = useNuxtData(key)
			if (data.value) {
				const result = data.value as IDataResult
				this.setData(result.rows)
				this.initialLoad.value = false
				this.loading.value = false
				return
			}
		}
		if (import.meta.server && this.contextKey.value) {
			const { data } = await useAsyncData(key, fetcher)
			if (data.value) {
				const result = data.value as IDataResult
				this.setData(result.rows)
				this.initialLoad.value = false
				this.loading.value = false
				return
			}
		}

		const returnedData: IDataResult = await fetcher()
		this.initialLoad.value = false
		this.loading.value = false

		this.setData(returnedData.rows)
	}
	async setAPIUrl(url: string) {
		this.loading.value = true
		this.apiUrl.value = url
		this.setContextKey(url)
		if (this.allData.value.length == 0)
			await this.refreshData()
	}
}
