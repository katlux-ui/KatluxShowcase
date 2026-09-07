import type { IDataResult, IDataFilter, IDataSort, IDataProviderOptions, ECacheStrategy } from '../types'
import { CFlatServerDataProvider } from './CFlatServerDataProvider';
import type { AAPIDataProvider } from './AAPIDataProvider';
import { RequestProvider } from '../RequestProvider/RequestProvider';
import { CompatRef } from '../utils/compatRef';


export class CAPIFlatServerDataProvider extends CFlatServerDataProvider implements AAPIDataProvider {

	apiUrl: CompatRef<string> = new CompatRef<string>("")
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: CompatRef<ECacheStrategy | null> = new CompatRef<ECacheStrategy | null>(null)
	cacheLifetime: CompatRef<number> = new CompatRef<number>(0)
	refreshOnMutation: CompatRef<boolean | undefined> = new CompatRef<boolean | undefined>(true) // Default true for server

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.cacheStrategy) this.cacheStrategy.value = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime.value = options.cacheLifetime
		if (options?.refreshOnMutation !== undefined) this.refreshOnMutation.value = options.refreshOnMutation

		this.requestProvider.onDataReceived((data: any) => {
			if (data) {
				this.pageData.value = data.rows || data;
				if (data.rowCount !== undefined) {
					this.rowCount.value = data.rowCount;
				}
			}
		})
	}
	override async refresh(hardRefresh: boolean = false): Promise<void> {
		if (hardRefresh && this.requestProvider.cacheProvider) {
			await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl.value)
		}
		this.loading.value = true
		try {
			await this.loadPageData(hardRefresh ? { disableCache: true } : undefined)
		} finally {
			this.loading.value = false
		}
	}

	async refreshData(options?: { disableCache?: boolean }): Promise<void> {
		await this.refresh(options?.disableCache ?? false)
	}

	async setAPIUrl(url: string) {
		this.apiUrl.value = url
		this.setContextKey(url)
		if (this.cacheStrategy.value) this.requestProvider.setCacheProvider(this.cacheStrategy.value)
		if (this.cacheLifetime.value) this.requestProvider.setCacheLifetime(this.cacheLifetime.value)

		await this.setPageDataHandler(
			async (
				currentPage: number,
				pageSize: number,
				filter: IDataFilter,
				sortList: IDataSort[],
				options?: { disableCache?: boolean }
			): Promise<IDataResult> => {
				// Register request - execution happens automatically
				// Always await the promise - loadPageData will decide whether to await the fetcher
				const queryParams: any = {
					pageNumber: currentPage,
					pageSize: pageSize,
				}
				if (filter && filter.active) {
					queryParams.filter = filter
				}
				if (sortList && sortList.length > 0) {
					queryParams.sortList = sortList
				}
				return await this.requestProvider.registerRequest<IDataResult>(this.apiUrl.value, {
					query: queryParams,
					deduplicate: this.deduplicate.value as boolean,
					nuxtApp: this.context,
					context: this.context,
					disableCache: options?.disableCache
				})
			}
		)
	}

	async delete(items: any[]): Promise<void> {
		if (!this.apiUrl.value) return
		if (!items || items.length === 0) return

		const ids = items.map(i => i.id)

		// Use RequestProvider for the delete request
		await this.requestProvider.registerRequest(this.apiUrl.value, {
			method: 'DELETE',
			body: { id: ids },
			nuxtApp: this.context,
			context: this.context
		})

		// Refresh data (refetch from server)
		if (this.refreshOnMutation.value !== false) {
			// Clear client-side cache for this resource
			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl.value)
			}

			await this.refresh(true)
		}
	}

	async create(item: any): Promise<void> {
		if (!this.apiUrl.value) return
		await this.requestProvider.registerRequest(this.apiUrl.value, {
			method: 'POST',
			body: item,
			nuxtApp: this.context,
			context: this.context
		})
		if (this.refreshOnMutation.value !== false) {
			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl.value)
			}
			await this.refresh(true)
		}
	}

	async update(item: any): Promise<void> {
		if (!this.apiUrl.value) return
		await this.requestProvider.registerRequest(this.apiUrl.value, {
			method: 'PUT',
			body: item,
			nuxtApp: this.context,
			context: this.context
		})
		if (this.refreshOnMutation.value !== false) {
			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl.value)
			}
			await this.refresh(true)
		}
	}
}
