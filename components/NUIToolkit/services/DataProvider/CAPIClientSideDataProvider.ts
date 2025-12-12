import { ref, type Ref } from 'vue'
import type { IDataResult, IDataFilter, IDataSort, IDataProviderOptions } from '../types'
import { CClientSideDataProvider } from './CClientSideDataProvider';
import { AAPIDataProvider } from './AAPIDataProvider';
import { RequestProvider } from '../RequestProvider/RequestProvider';
import { ECacheStrategy } from '../types';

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

		if (this.SSR.value && this.contextKey.value && this.initialLoad.value) {
			const { data } = useNuxtData(key)
			if (data.value) {
				const result = data.value as IDataResult
				this.setData(result.rows)
				this.initialLoad.value = false
				this.loading.value = false
				return
			}
		}

		// Set loading state before fetching
		this.loading.value = true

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
	setAPIUrl(url: string): Promise<void> {
		this.apiUrl.value = url
		this.setContextKey(url)

		let promise: Promise<void>

		// Skip loading data during initial load when SSR is disabled
		// This ensures server and client have consistent empty state for hydration
		if (!this.SSR.value && import.meta.client && this.initialLoad.value) {
			promise = Promise.resolve()
		} else if (this.allData.value.length == 0) {
			// Only set loading=true when we're actually going to fetch
			// This prevents hydration mismatch during initial client-side mount
			this.loading.value = true
			promise = this.refreshData().catch(err => {
				console.error('[CAPIClientSideDataProvider] Error refreshing data:', err)
				this.loading.value = false
			})
		} else {
			promise = Promise.resolve()
		}

		// Register with parent class for SSR/client handling
		AAPIDataProvider.registerProvider(this, url, promise, !!this.SSR.value)

		return promise
	}
}
