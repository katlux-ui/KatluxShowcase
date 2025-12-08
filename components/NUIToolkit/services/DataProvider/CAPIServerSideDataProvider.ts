import { ref, type Ref } from 'vue'
import type { IDataResult, IDataFilter, IDataSort, IDataProviderOptions } from './types'
import { CServerSideDataProvider } from './CServerSideDataProvider';
import { AAPIDataProvider } from './AAPIDataProvider';
import { RequestProvider } from '../RequestProvider/RequestProvider';

export class CAPIServerSideDataProvider extends CServerSideDataProvider implements AAPIDataProvider {

	apiUrl: Ref<string> = ref("")
	requestProvider: RequestProvider = new RequestProvider()

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.cacheStrategy) this.requestProvider.setCacheProvider(options?.cacheStrategy)
		if (options?.cacheLifetime) this.requestProvider.setCacheLifetime(options?.cacheLifetime)
	}

	async setAPIUrl(url: string) {
		this.apiUrl.value = url
		this.setContextKey(url)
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
