import type { TDataRow, IDataResult, ITreeDataProviderOptions, IProviderEncryptionOptions, ECacheStrategy } from '../types'
import { CTreeClientDataProvider } from './CTreeClientDataProvider'
import type { AAPIDataProvider } from './AAPIDataProvider'
import { getCipherProvider, isDataEncrypted, buildEncryptionContext, clearCachedCipherProvider, decryptPageRows } from './encryptionHelpers'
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
	private _lastDataReceivedPromise: Promise<void> | null = null

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		if (options?.cacheStrategy) {
			this.cacheStrategy = options.cacheStrategy
			this.requestProvider.setCacheProvider(options.cacheStrategy)
		}
		if (options?.cacheLifetime !== undefined) {
			this.cacheLifetime = options.cacheLifetime
			this.requestProvider.setCacheLifetime(options.cacheLifetime)
		}
		if (options?.refreshOnMutation !== undefined) this.refreshOnMutation = options.refreshOnMutation
		if (options?.contextKey) this.contextKey = options.contextKey
		if (options?.encryption) {
			this.encryption = options.encryption
			this.requestProvider.setEncryption(options.encryption)
		}

		this.requestProvider.onDataReceived((data: any) => {
			if (data) {
				const normalized = normalizeDataResult(data)
				const rows = normalized ? normalized.rows : (data.rows || data)
				this._applyTreeData(Array.isArray(rows) ? rows : [])
				this._lastDataReceivedPromise = this.loadPageData()
			}
		})
	}

	override setEncryption(encryption?: IProviderEncryptionOptions): void {
		super.setEncryption(encryption)
		this.requestProvider.setEncryption(encryption)
	}

	override clearEncryption(): void {
		super.clearEncryption()
		this.requestProvider.clearEncryption()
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

		const shouldSkipDecryption = Boolean(this.encryption?.lazy ?? (this.encryption?.fields && this.encryption.fields.length > 0))
		const fetcher = async (): Promise<any> => {
			const promise = this.requestProvider.registerRequest<any>(this.apiUrl, {
				deduplicate: this.deduplicate,
				context: this.context,
				disableCache,
				skipDecryption: shouldSkipDecryption
			})
			if (this.SSR && typeof window === 'undefined') return await promise
			const res = await promise
			if (shouldSkipDecryption) {
				await this.loadPageData()
			}
			return res
		}
		const key = `${this.contextKey}`

		// 1. Hydration: use already-fetched SSR data on client
		if (this.contextKey && this.initialLoad && !disableCache) {
			let result = getSSRData<any>(key, this.context)
			if (result) {
				const cipherProvider = getCipherProvider(this.encryption)
				if (!shouldSkipDecryption && cipherProvider && (isDataEncrypted(cipherProvider, result) || (this.encryption?.fields && this.encryption.fields.length > 0))) {
					result = await cipherProvider.decrypt(result, buildEncryptionContext(this.encryption, this.apiUrl, this.idKey))
				}
				const normalized = normalizeDataResult(result)
				if (normalized) {
					this._applyTreeData(normalized.rows)
					await this.loadPageData()
					this.initialLoad = false
					this.loading = false
					this.notify()
					return
				}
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
					this._applyTreeData(normalized.rows)
					await this.loadPageData()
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
					disableCache,
					skipDecryption: shouldSkipDecryption
				})
				if (this._lastDataReceivedPromise) {
					await this._lastDataReceivedPromise
					this._lastDataReceivedPromise = null
				}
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
			if (this._lastDataReceivedPromise) {
				await this._lastDataReceivedPromise
				this._lastDataReceivedPromise = null
			}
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
			let ssrData = getSSRData<any>(this.contextKey, this.context)
			if (ssrData) {
				const cipherProvider = getCipherProvider(this.encryption)
				const shouldSkipDecryption = Boolean(this.encryption?.lazy ?? (this.encryption?.fields && this.encryption.fields.length > 0))
				if (!shouldSkipDecryption && cipherProvider && (isDataEncrypted(cipherProvider, ssrData) || (this.encryption?.fields && this.encryption.fields.length > 0))) {
					ssrData = await cipherProvider.decrypt(ssrData, buildEncryptionContext(this.encryption, this.apiUrl, this.idKey))
				}
				const normalized = normalizeDataResult(ssrData)
				if (normalized) {
					this._applyTreeData(normalized.rows)
					await this.loadPageData()
					this.initialLoad = false
					this.loading = false
					this.notify()
					return
				}
			}
		}

		if (this.allData.length === 0) {
			await this.refreshData()
		} else {
			this.loading = false
			this.notify()
		}
	}

	async create(item: TRow): Promise<void> {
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
			if (result && typeof result === 'object' && 'item' in result) {
				this.allData.push((result as { item: TRow }).item)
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

	async update(item: TRow): Promise<void> {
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
			const index = this.allData.findIndex(row => (row as Record<string, unknown>)[this.idKey] === (item as Record<string, unknown>)[this.idKey])
			if (index !== -1) {
				if (result && typeof result === 'object' && 'item' in result) {
					this.allData[index] = (result as { item: TRow }).item
				} else {
					if (this.encryption?.enabled) {
						const cipher = getCipherProvider(this.encryption)
						if (cipher) {
							const encryptedUpdate = await cipher.encrypt(item, buildEncryptionContext(this.encryption, this.apiUrl, this.idKey))
							this.allData[index] = { ...this.allData[index], ...encryptedUpdate }
						} else {
							this.allData[index] = { ...this.allData[index], ...item }
						}
					} else {
						this.allData[index] = { ...this.allData[index], ...item }
					}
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

	async delete(items: TRow[]): Promise<void> {
		if (!this.apiUrl) return
		if (!items || items.length === 0) return

		const ids = items.map(i => (i as Record<string, unknown>)[this.idKey] ?? (i as Record<string, unknown>).id)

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

	override async loadPageData(): Promise<void> {
		await super.loadPageData()
		if (this.encryption?.enabled && this.pageData && this.pageData.length > 0) {
			const { rows, decrypted } = await decryptPageRows(this.pageData, this.encryption, this.apiUrl, this.idKey)
			if (decrypted) {
				this.pageData = rows
				this.notify()
			}
		}
	}
}
