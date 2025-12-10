import { ref, type Ref } from 'vue'
import type { IDataResult, IDataFilter, IDataSort, IDataProviderOptions } from './types'
import { CClientSideDataProvider } from './CClientSideDataProvider';
import { AAPIDataProvider } from './AAPIDataProvider';
import { RequestProvider } from '../RequestProvider/RequestProvider';
import { ECacheStrategy } from '../RequestProvider/types';

export class CAPIClientSideDataProvider extends CClientSideDataProvider implements AAPIDataProvider {

	apiUrl: Ref<string> = ref("")
	contextKey: Ref<string> = ref("")
	initialLoad: Ref<boolean> = ref(true)
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: Ref<ECacheStrategy | null> = ref(null)
	cacheLifetime: Ref<number> = ref(0)

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.cacheStrategy) this.cacheStrategy.value = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime.value = options.cacheLifetime
	}
	setContextKey(key: string) {
		this.contextKey.value = key
		this.requestProvider.cacheKey = key
		if (this.cacheStrategy.value) this.requestProvider.setCacheProvider(this.cacheStrategy.value, key)
		if (this.cacheLifetime.value) this.requestProvider.setCacheLifetime(this.cacheLifetime.value)
	}
	override async refreshData(): Promise<void> {
		if (!this.SSR.value && import.meta.server) return;

		const fetcher = async (): Promise<IDataResult> => {
			return await this.requestProvider.request<IDataResult>(this.apiUrl.value)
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
