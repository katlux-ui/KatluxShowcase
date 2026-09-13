import type { TDataRow, IDataResult, ITreeDataProviderOptions, ECacheStrategy } from '../types'
import { CTreeClientDataProvider } from './CTreeClientDataProvider'
import type { AAPIDataProvider } from './AAPIDataProvider'
import { RequestProvider } from '../RequestProvider/RequestProvider'
import { getSSRData, fetchWithSSR, clearSSRData } from '../hydration'
import { normalizeDataResult } from '../utils/dataHelper'

export class CAPITreeClientDataProvider<TRow extends TDataRow = TDataRow> extends CTreeClientDataProvider<TRow> implements AAPIDataProvider {

	apiUrl: string = ""
	contextKey: string = ""
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: ECacheStrategy | null = null
	cacheLifetime: number = 0
	refreshOnMutation: boolean | undefined = undefined

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		if (options?.cacheStrategy) this.cacheStrategy = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime = options.cacheLifetime
		if (options?.refreshOnMutation !== undefined) this.refreshOnMutation = options.refreshOnMutation
		if (options?.contextKey) this.contextKey = options.contextKey

		this.requestProvider.onDataReceived((data: any) => {
			if (data) {
				const normalized = normalizeDataResult(data)
				this.setData(normalized ? normalized.rows : (data.rows || data))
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
			this.notify()
		}
	}

	private async _initialFetch(disableCache: boolean = false): Promise<void> {
		if (!this.SSR && typeof window === 'undefined') return

		const fetcher = async (): Promise<any> => {
			const promise = this.requestProvider.registerRequest<any>(this.apiUrl, {
				deduplicate: this.deduplicate,
				context: this.context,
				disableCache
			})
			if (this.SSR && typeof window === 'undefined') return await promise
			return promise
		}
		const key = `${this.contextKey}`

		// 1. Hydration: use already-fetched SSR data on client
		if (this.contextKey && this.initialLoad && !disableCache) {
			const result = getSSRData<any>(key, this.context)
			const normalized = normalizeDataResult(result)
			if (normalized) {
				this.setData(normalized.rows)
				this.initialLoad = false
				this.loading = false
				this.notify()
				return
			}
		}

		// 2. Server-side: use fetchWithSSR for hydration serialization
		if (typeof window === 'undefined' && this.contextKey) {
			if (disableCache) {
				clearSSRData(key, this.context)
			}
			try {
				const result = await fetchWithSSR<any>(key, fetcher, this.context)
				const normalized = normalizeDataResult(result)
				if (normalized) {
					this.setData(normalized.rows)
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
				await this.requestProvider.registerRequest<any>(this.apiUrl, {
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
			const ssrData = getSSRData<any>(this.contextKey, this.context)
			const normalized = normalizeDataResult(ssrData)
			if (normalized) {
				this.setData(normalized.rows)
				this.initialLoad = false
				this.loading = false
				this.notify()
				return
			}
		}

		if (this.allData.length === 0) {
			await this.refreshData()
		} else {
			this.loading = false
			this.notify()
		}
	}

	async create(item: any): Promise<void> {
		if (!this.apiUrl) return

		// Use RequestProvider for the create request
		const result = await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'POST',
			body: item,
			context: this.context
		})

		if (this.refreshOnMutation) {
			await this.refresh(true)
		} else {
			// Optimistic UI update or fetch fresh data
			if (result && (result as any).item) {
				this.allData.push((result as any).item)
				this.invalidateStaticCache()
				this.loadPageData()
			} else {
				// Fallback if no item returned
				await this.refresh(true)
			}

			// Clear cache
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

		// Use RequestProvider for the update request
		const result = await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'PUT',
			body: item,
			context: this.context
		})

		if (this.refreshOnMutation) {
			await this.refresh(true)
		} else {
			// Local update
			const index = this.allData.findIndex(row => row[this.idKey] === item[this.idKey])
			if (index !== -1) {
				if (result && (result as any).item) {
					this.allData[index] = (result as any).item
				} else {
					this.allData[index] = { ...this.allData[index], ...item }
				}
				this.invalidateStaticCache()
				this.loadPageData()
			}

			// Clear cache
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
			this.invalidateStaticCache()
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
