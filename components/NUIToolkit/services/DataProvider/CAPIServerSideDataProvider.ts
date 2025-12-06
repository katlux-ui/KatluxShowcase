import { ref, type Ref } from 'vue'
import type { IDataResult, IDataFilter, IDataSort, IDataProviderOptions } from './types'
import { CServerSideDataProvider } from './CServerSideDataProvider';
import { AAPIDataProvider } from './AAPIDataProvider';

export class CAPIServerSideDataProvider extends CServerSideDataProvider implements AAPIDataProvider {

	apiUrl: Ref<string> = ref("")
	constructor(options?: IDataProviderOptions) {
		super(options)
	}

	async setAPIUrl(url: string) {
		this.apiUrl.value = url
		this.setContextKey(url)
		this.setPageDataHandler(
			async (
				currentPage: number,
				pageSize: number,
				filter: IDataFilter,
				sortList: IDataSort[]
			): Promise<IDataResult> => {
				return await $fetch<IDataResult>(this.apiUrl.value, {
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
