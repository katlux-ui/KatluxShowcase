import type { IDataResult, IDataProviderOptions, ECacheStrategy } from '../types'
import { CFlatClientDataProvider } from './CFlatClientDataProvider';
import type { AAPIDataProvider } from './AAPIDataProvider';
import { RequestProvider } from '../RequestProvider/RequestProvider';
import { getSSRData, fetchWithSSR, clearSSRData } from '../hydration'

export class CAPIFlatClientDataProvider<TRow = TDataRow> extends CFlatClientDataProvider<TRow> implements AAPIDataProvider {
	apiUrl: string = ""
	contextKey: string = ""
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: ECacheStrategy | null = null
	cacheLifetime: number = 0
	refreshOnMutation: boolean | undefined = undefined

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.cacheStrategy) this.cacheStrategy = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime = options.cacheLifetime
		if (options?.refreshOnMutation !== undefined) this.refreshOnMutation = options.refreshOnMutation

		this.requestProvider.onDataReceived((data: any) => {
			if (data) {
				this.setData(data.rows || data)
			}
		})
	}

	setContextKey(key: string) {
		this.contextKey = key
		this.requestProvider.cacheKey = key
		if (this.cacheStrategy) this.requestProvider.setCacheProvider(this.cacheStrategy)
		if (this.cacheLifetime) this.requestProvider.setCacheLifetime(this.cacheLifetime)
	}

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		await this.refreshData({ disableCache: hardRefresh })
	}

	override async refreshData(options?: { disableCache?: boolean }): Promise<void> {
		// If no lastUrl yet (initial load), run the full SSR-aware fetch path
		if (!this.requestProvider.hasLastUrl()) {
			await this._initialFetch(options?.disableCache ?? false)
			return
		}
		// Subsequent refreshes: delegate to RequestProvider
		this.loading = true
		this.error = null
		try {
			await this.requestProvider.refresh(options?.disableCache ?? false)
		} catch (err) {
			this.error = err
			throw err
		} finally {
			this.loading = false
		}
	}

	private async _initialFetch(disableCache: boolean = false): Promise<void> {
		if (!this.SSR && import.meta.server) return

		const fetcher = async (): Promise<IDataResult> => {
			const promise = this.requestProvider.registerRequest<IDataResult>(this.apiUrl, {
				deduplicate: this.deduplicate,
				context: this.context,
				disableCache
			})
			if (this.SSR && import.meta.server) return await promise
			return promise
		}
		const key = `${this.contextKey}`

		// 1. Hydration: use already-fetched SSR data on client
		if (this.contextKey && this.initialLoad && !disableCache) {
			const result = getSSRData<IDataResult>(key, this.context)
			if (result && result.rows) {
				this.setData(result.rows)
				this.initialLoad = false
				this.loading = false
				this.notify()
				return
			}
		}

		// 2. Server-side: use fetchWithSSR for hydration serialization
		if (import.meta.server && this.contextKey) {
			if (disableCache) {
				clearSSRData(key, this.context)
			}
			try {
				const result = await fetchWithSSR<IDataResult>(key, fetcher, this.context)
				if (result && result.rows) {
					this.setData(result.rows)
					return
				}
			} finally {
				this.initialLoad = false
				this.loading = false
				this.notify()
			}
		}

		// 3. Non-SSR client: await request
		if (!this.SSR) {
			try {
				await this.requestProvider.registerRequest<IDataResult>(this.apiUrl, {
					deduplicate: this.deduplicate,
					context: this.context,
					disableCache
				})
				this.error = null
			} catch (err) {
				this.error = err
			} finally {
				this.initialLoad = false
				this.loading = false
				this.notify()
			}
			return
		}

		// 4. SSR client-side fallback: await the request
		try {
			await fetcher()
		} catch (err) {
			this.error = err
		} finally {
			this.initialLoad = false
			this.loading = false
			this.notify()
		}
	}

	async setAPIUrl(url: string) {
		this.apiUrl = url
		if (!this.contextKey) {
			this.setContextKey(this.urlPageParam ? `${url}:${this.urlPageParam}` : url)
		}

		// Synchronous SSR hydration check on client
		if (this.SSR && this.initialLoad) {
			const ssrData = getSSRData<IDataResult>(this.contextKey, this.context)
			if (ssrData && ssrData.rows) {
				this.setData(ssrData.rows)
				this.initialLoad = false
				this.loading = false
				this.notify()
				return
			}
		}

		this.loading = true
		this.error = null
		try {
			if (this.allData.length === 0)
				await this.refreshData()
		} finally {
			this.loading = false
		}
	}

	async create(item: any): Promise<void> {
		if (!this.apiUrl) return

		const result = await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'POST',
			body: item,
			context: this.context
		})

		if (this.refreshOnMutation) {
			await this.refresh(true)
		} else {
			if (result && (result as any).item) {
				this.allData = [...this.allData, (result as any).item]
				this.loadPageData() // Refresh view
			} else {
				// Fallback if no item returned
				await this.refresh(true)
			}

			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl)
			}
			if (this.contextKey) {
				clearSSRData(this.contextKey, this.context)
			}
		}
	}

	async update(item: any): Promise<void> {
		if (!this.apiUrl) return

		const result = await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'PUT',
			body: item,
			context: this.context
		})

		if (this.refreshOnMutation) {
			await this.refresh(true)
		} else {
			const index = this.allData.findIndex(row => row[this.idKey] === item[this.idKey])
			if (index !== -1) {
				if (result && (result as any).item) {
					this.allData[index] = (result as any).item
				} else {
					this.allData[index] = { ...this.allData[index], ...item }
				}
				this.loadPageData()
			}

			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl)
			}
			if (this.contextKey) {
				clearSSRData(this.contextKey, this.context)
			}
		}
	}

	async delete(items: any[]): Promise<void> {
		if (!this.apiUrl) return
		if (!items || items.length === 0) return

		const ids = items.map(i => i[this.idKey] ?? i.id)

		// Use RequestProvider for the delete request
		await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'DELETE',
			body: { id: ids },
			context: this.context
		})

		if (this.refreshOnMutation) {
			// Refresh data from server with cache disabled
			await this.refresh(true)
		} else {
			// Optimization: Remove deleted items locally instead of refetching
			const idsToDelete = new Set(ids)
			this.allData = this.allData.filter(row => !idsToDelete.has(row[this.idKey]))
			this.loadPageData()

			// Clear the cache for this provider to prevent stale data on reload
			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl)
			}
			// Also clear internal SSR cache for this key
			if (this.contextKey) {
				clearSSRData(this.contextKey, this.context)
			}
		}
	}
}
