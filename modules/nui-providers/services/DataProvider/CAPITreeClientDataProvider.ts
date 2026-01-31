import { ref, type Ref } from 'vue'
import type { IDataResult, ITreeDataProviderOptions, ECacheStrategy } from '../types'
import { CTreeClientDataProvider } from './CTreeClientDataProvider'
import type { AAPIDataProvider } from './AAPIDataProvider'
import { RequestProvider } from '../RequestProvider/RequestProvider'


export class CAPITreeClientDataProvider extends CTreeClientDataProvider implements AAPIDataProvider {

	apiUrl: Ref<string> = ref("")
	contextKey: Ref<string> = ref("")
	initialLoad: Ref<boolean> = ref(true)
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: Ref<ECacheStrategy | null> = ref(null)
	cacheLifetime: Ref<number> = ref(0)

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		if (options?.cacheStrategy) this.cacheStrategy.value = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime.value = options.cacheLifetime
	}

	setContextKey(key: string) {
		this.contextKey.value = key
		this.requestProvider.cacheKey = key
		if (this.cacheStrategy.value) this.requestProvider.setCacheProvider(this.cacheStrategy.value)
		if (this.cacheLifetime.value) this.requestProvider.setCacheLifetime(this.cacheLifetime.value)
	}

	override async refreshData(): Promise<void> {
		if (!this.SSR.value && import.meta.server) return;

		const fetcher = async (): Promise<IDataResult> => {
			// Register request - execution happens automatically
			const promise = this.requestProvider.registerRequest<IDataResult>(this.apiUrl.value, { deduplicate: this.deduplicate.value as boolean, nuxtApp: this.nuxtApp })

			// If SSR is enabled and we're on server, await to ensure content is ready for rendering
			if (this.SSR.value && import.meta.server) {
				return await promise
			}

			// For non-SSR, return promise - useAsyncData will handle it
			return promise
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

		// For non-SSR client-side, register and handle asynchronously
		if (!this.SSR.value) {
			const promise = this.requestProvider.registerRequest<IDataResult>(this.apiUrl.value, { deduplicate: this.deduplicate.value as boolean, nuxtApp: this.nuxtApp })
			// Don't await - deliver when finished
			promise.then((returnedData) => {
				this.initialLoad.value = false
				this.loading.value = false
				this.setData(returnedData.rows)
			}).catch(() => {
				this.initialLoad.value = false
				this.loading.value = false
			})
			return
		}

		// SSR client-side or fallback: await the request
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
