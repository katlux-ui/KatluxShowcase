import { ref, type Ref } from 'vue'
import type { IDataResult, IDataFilter, IDataSort, IDataProviderOptions } from './types'
import { CServerSideDataProvider } from './CServerSideDataProvider';
import { AAPIDataProvider } from './AAPIDataProvider';
import { RequestProvider } from '../RequestProvider/RequestProvider';
import { ECacheStrategy } from '../RequestProvider/types';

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
				return await this.requestProvider.request<IDataResult>(this.apiUrl.value, {
					query: {
						pageNumber: currentPage,
						pageSize: pageSize,
						filter: filter,
						sortList: sortList,
					},
				})
			}
		)
	}
}
