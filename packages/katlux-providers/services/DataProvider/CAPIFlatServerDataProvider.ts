import type { IDataResult, IDataFilter, IDataSort, IDataProviderOptions, ECacheStrategy } from '../types'
import { CFlatServerDataProvider } from './CFlatServerDataProvider';
import type { AAPIDataProvider } from './AAPIDataProvider';
import { RequestProvider } from '../RequestProvider/RequestProvider';

export class CAPIFlatServerDataProvider extends CFlatServerDataProvider implements AAPIDataProvider {
	apiUrl: string = ""
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: ECacheStrategy | null = null
	cacheLifetime: number = 0
	refreshOnMutation: boolean | undefined = true // Default true for server

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.cacheStrategy) this.cacheStrategy = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime = options.cacheLifetime
		if (options?.refreshOnMutation !== undefined) this.refreshOnMutation = options.refreshOnMutation

		this.requestProvider.onDataReceived((data: any) => {
			if (data) {
				this.pageData = data.rows || data;
				if (data.rowCount !== undefined) {
					this.rowCount = data.rowCount;
				}
			}
		})
	}

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		if (hardRefresh && this.requestProvider.cacheProvider) {
			await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl)
		}
		this.loading = true
		try {
			await this.loadPageData(hardRefresh ? { disableCache: true } : undefined)
		} finally {
			this.loading = false
		}
	}

	async refreshData(options?: { disableCache?: boolean }): Promise<void> {
		await this.refresh(options?.disableCache ?? false)
	}

	async setAPIUrl(url: string) {
		this.apiUrl = url
		this.setContextKey(url)
		if (this.cacheStrategy) this.requestProvider.setCacheProvider(this.cacheStrategy)
		if (this.cacheLifetime) this.requestProvider.setCacheLifetime(this.cacheLifetime)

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
				return await this.requestProvider.registerRequest<IDataResult>(this.apiUrl, {
					query: queryParams,
					deduplicate: this.deduplicate,
					nuxtApp: this.context,
					context: this.context,
					disableCache: options?.disableCache
				})
			}
		)
	}

	async delete(items: any[]): Promise<void> {
		if (!this.apiUrl) return
		if (!items || items.length === 0) return

		const ids = items.map(i => i.id)

		// Use RequestProvider for the delete request
		await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'DELETE',
			body: { id: ids },
			nuxtApp: this.context,
			context: this.context
		})

		// Refresh data (refetch from server)
		if (this.refreshOnMutation !== false) {
			// Clear client-side cache for this resource
			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl)
			}

			await this.refresh(true)
		}
	}

	async create(item: any): Promise<void> {
		if (!this.apiUrl) return
		await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'POST',
			body: item,
			nuxtApp: this.context,
			context: this.context
		})
		if (this.refreshOnMutation !== false) {
			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl)
			}
			await this.refresh(true)
		}
	}

	async update(item: any): Promise<void> {
		if (!this.apiUrl) return
		await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'PUT',
			body: item,
			nuxtApp: this.context,
			context: this.context
		})
		if (this.refreshOnMutation !== false) {
			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl)
			}
			await this.refresh(true)
		}
	}
}
