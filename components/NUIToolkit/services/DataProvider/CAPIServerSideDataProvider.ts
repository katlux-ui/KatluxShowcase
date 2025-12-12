import { ref, type Ref } from 'vue'
import type { IDataResult, IDataFilter, IDataSort, IDataProviderOptions } from '../types'
import { CServerSideDataProvider } from './CServerSideDataProvider';
import { AAPIDataProvider } from './AAPIDataProvider';
import { RequestProvider } from '../RequestProvider/RequestProvider';
import { ECacheStrategy } from '../types';

export class CAPIServerSideDataProvider extends CServerSideDataProvider implements AAPIDataProvider {

	apiUrl: Ref<string> = ref("")
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: Ref<ECacheStrategy | null> = ref(null)
	cacheLifetime: Ref<number> = ref(0)

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.cacheStrategy) this.cacheStrategy.value = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime.value = options.cacheLifetime

	}
	setAPIUrl(url: string): Promise<void> {
		this.apiUrl.value = url
		this.setContextKey(url)
		this.requestProvider.cacheKey = this.contextKey.value
		if (this.cacheStrategy.value) this.requestProvider.setCacheProvider(this.cacheStrategy.value, this.contextKey.value)
		if (this.cacheLifetime.value) this.requestProvider.setCacheLifetime(this.cacheLifetime.value)

		// Return the promise so it CAN be awaited during SSR
		// But doesn't HAVE to be awaited on client for parallel fetching
		const promise = this.setPageDataHandler(
			async (
				currentPage: number,
				pageSize: number,
				filter: IDataFilter,
				sortList: IDataSort[]
			): Promise<IDataResult> => {
				return await this.requestProvider.request<IDataResult>(this.apiUrl.value, {
					query: {
						pageNumber: currentPage,
						pageSize: pageSize,
						filter: filter,
						sortList: sortList,
					},
				})
			}
		).catch(err => {
			console.error('[CAPIServerSideDataProvider] Error setting page data handler:', err)
		}) || Promise.resolve()

		// Register with parent class for SSR/client handling
		AAPIDataProvider.registerProvider(this, url, promise, !!this.SSR.value)

		return promise
	}
}
