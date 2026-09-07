import type { IDataResult, ITreeDataProviderOptions, ECacheStrategy } from '../types'
import { CTreeClientDataProvider } from './CTreeClientDataProvider'
import type { AAPIDataProvider } from './AAPIDataProvider'
import { RequestProvider } from '../RequestProvider/RequestProvider'
import { getNuxtData, getAsyncData, clearNuxtDataKey } from '@katlux/providers/nuxtAppCompat'
import { CompatRef } from '../utils/compatRef'


export class CAPITreeClientDataProvider extends CTreeClientDataProvider implements AAPIDataProvider {

	apiUrl: CompatRef<string> = new CompatRef<string>("")
	contextKey: CompatRef<string> = new CompatRef<string>("")
	initialLoad: CompatRef<boolean> = new CompatRef<boolean>(true)
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: CompatRef<ECacheStrategy | null> = new CompatRef<ECacheStrategy | null>(null)
	cacheLifetime: CompatRef<number> = new CompatRef<number>(0)
	refreshOnMutation: CompatRef<boolean | undefined> = new CompatRef<boolean | undefined>(undefined)

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		if (options?.cacheStrategy) this.cacheStrategy.value = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime.value = options.cacheLifetime
		if (options?.refreshOnMutation !== undefined) this.refreshOnMutation.value = options.refreshOnMutation

		this.requestProvider.onDataReceived((data: any) => {
			if (data) {
				this.setData(data.rows || data)
			}
		})
	}

	setContextKey(key: string) {
		this.contextKey.value = key
		this.requestProvider.cacheKey = key
		if (this.cacheStrategy.value) this.requestProvider.setCacheProvider(this.cacheStrategy.value)
		if (this.cacheLifetime.value) this.requestProvider.setCacheLifetime(this.cacheLifetime.value)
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
		this.loading.value = true
		this.error.value = null
		try {
			await this.requestProvider.refresh(options?.disableCache ?? false)
		} catch (err) {
			this.error.value = err
			throw err
		} finally {
			this.loading.value = false
		}
	}

	private async _initialFetch(disableCache: boolean = false): Promise<void> {
		if (!this.SSR.value && import.meta.server) return

		const fetcher = async (): Promise<IDataResult> => {
			const promise = this.requestProvider.registerRequest<IDataResult>(this.apiUrl.value, {
				deduplicate: this.deduplicate.value as boolean,
				nuxtApp: this.nuxtApp,
				disableCache
			})
			if (this.SSR.value && import.meta.server) return await promise
			return promise
		}
		const key = `${this.contextKey.value}`

		// 1. Hydration: use already-fetched SSR data on client
		if (this.contextKey.value && this.initialLoad.value && !disableCache) {
			const { data } = getNuxtData(key, this.nuxtApp)
			if (data.value) {
				const result = data.value as IDataResult
				this.setData(result.rows)
				this.initialLoad.value = false
				this.loading.value = false
				return
			}
		}

		// 2. Server-side: use useAsyncData for Nuxt hydration serialization
		if (import.meta.server && this.contextKey.value) {
			if (disableCache) {
				clearNuxtDataKey(key, this.nuxtApp)
			}
			const { data } = await getAsyncData<IDataResult>(key, fetcher, this.nuxtApp)
			if (data.value) {
				const result = data.value as IDataResult
				this.setData(result.rows)
				this.initialLoad.value = false
				this.loading.value = false
				return
			}
		}

		// 3. Non-SSR client: fire-and-forget, onDataReceived handles delivery
		if (!this.SSR.value) {
			const promise = this.requestProvider.registerRequest<IDataResult>(this.apiUrl.value, {
				deduplicate: this.deduplicate.value as boolean,
				nuxtApp: this.nuxtApp,
				disableCache
			})
			promise.then(() => {
				this.error.value = null
				this.initialLoad.value = false
				this.loading.value = false
			}).catch((err) => {
				this.error.value = err
				this.initialLoad.value = false
				this.loading.value = false
			})
			return
		}

		// 4. SSR client-side fallback: await the request
		try {
			await fetcher()
		} catch (err) {
			this.error.value = err
		} finally {
			this.initialLoad.value = false
			this.loading.value = false
		}
	}

	async setAPIUrl(url: string) {
		this.loading.value = true
		this.error.value = null
		this.apiUrl.value = url
		this.setContextKey(url)
		if (this.allData.value.length == 0)
			await this.refreshData()
	}

	async create(item: any): Promise<void> {
		if (!this.apiUrl.value) return

		// Use RequestProvider for the create request
		const result = await this.requestProvider.registerRequest(this.apiUrl.value, {
			method: 'POST',
			body: item,
			nuxtApp: this.nuxtApp
		})

		if (this.refreshOnMutation.value) {
			await this.refresh(true)
		} else {
			// Optimistic UI update or fetch fresh data
			if (result && (result as any).item) {
				this.allData.value = [...this.allData.value, (result as any).item]
				this.loadPageData()
			} else {
				// Fallback if no item returned
				await this.refresh(true)
			}

			// Clear cache
			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl.value)
			}
			if (this.contextKey.value) {
				clearNuxtDataKey(this.contextKey.value, this.nuxtApp)
			}
		}
	}

	async update(item: any): Promise<void> {
		if (!this.apiUrl.value) return

		// Use RequestProvider for the update request
		const result = await this.requestProvider.registerRequest(this.apiUrl.value, {
			method: 'PUT',
			body: item,
			nuxtApp: this.nuxtApp
		})

		if (this.refreshOnMutation.value) {
			await this.refresh(true)
		} else {
			// Local update
			const index = this.allData.value.findIndex(row => row[this.idKey] === item[this.idKey])
			if (index !== -1) {
				if (result && (result as any).item) {
					this.allData.value[index] = (result as any).item
				} else {
					this.allData.value[index] = { ...this.allData.value[index], ...item }
				}
				// Trigger reactivity
				this.allData.value = [...this.allData.value]
				this.loadPageData()
			}

			// Clear cache
			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl.value)
			}
			if (this.contextKey.value) {
				clearNuxtDataKey(this.contextKey.value, this.nuxtApp)
			}
		}
	}

	async delete(items: any[]): Promise<void> {
		if (!this.apiUrl.value) return
		if (!items || items.length === 0) return

		const ids = items.map(i => i[this.idKey] ?? i.id)

		// Use RequestProvider for the delete request
		await this.requestProvider.registerRequest(this.apiUrl.value, {
			method: 'DELETE',
			body: { id: ids },
			nuxtApp: this.nuxtApp
		})

		if (this.refreshOnMutation.value) {
			// Refresh data from server with cache disabled
			await this.refresh(true)
		} else {
			// Optimization: Remove deleted items locally instead of refetching
			const idsToDelete = new Set(ids)
			this.allData.value = this.allData.value.filter(row => !idsToDelete.has(row[this.idKey]))
			this.loadPageData()

			// Clear the cache for this provider to prevent stale data on reload
			if (this.requestProvider.cacheProvider) {
				await this.requestProvider.cacheProvider.removeByPrefix(this.apiUrl.value)
			}
			// Also clear Nuxt's internal cache for this key
			if (this.contextKey.value) {
				clearNuxtDataKey(this.contextKey.value, this.nuxtApp)
			}
		}
	}
}
