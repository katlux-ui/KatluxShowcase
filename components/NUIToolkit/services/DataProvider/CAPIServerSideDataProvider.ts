import { ref, type Ref } from 'vue'
import type { IDataResult, IDataFilter, IDataSort, IDataProviderOptions, ECacheStrategy } from '../types'
import { CServerSideDataProvider } from './CServerSideDataProvider';
import type { AAPIDataProvider } from './AAPIDataProvider';
import { RequestProvider } from '../RequestProvider/RequestProvider';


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
	async setAPIUrl(url: string) {
		this.apiUrl.value = url
		this.setContextKey(url)
		this.requestProvider.cacheKey = this.contextKey.value
		if (this.cacheStrategy.value) this.requestProvider.setCacheProvider(this.cacheStrategy.value, this.contextKey.value)
		if (this.cacheLifetime.value) this.requestProvider.setCacheLifetime(this.cacheLifetime.value)

		await this.setPageDataHandler(
			async (
				currentPage: number,
				pageSize: number,
				filter: IDataFilter,
				sortList: IDataSort[]
			): Promise<IDataResult> => {
				// Register request - execution happens automatically
				// Always await the promise - loadPageData will decide whether to await the fetcher
				return await this.requestProvider.registerRequest<IDataResult>(this.apiUrl.value, {
					query: {
						pageNumber: currentPage,
						pageSize: pageSize,
						filter: filter,
						sortList: sortList,
					},
					deduplicate: this.deduplicate.value as boolean
				})
			}
		)
	}
}
