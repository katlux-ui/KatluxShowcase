import type { IDataResult, IDataFilter, IDataSort, ITreeDataProviderOptions, IProviderEncryptionOptions, ECacheStrategy, TreePaginationMode, TDataRow, TQueryTransportMethod, TFilterTransportMode } from '../types'
import { CTreeServerDataProvider } from './CTreeServerDataProvider'
import { prepareOutboundFilter, prepareOutboundSortList, hasEncryptedOutboundQuery, resolveOutboundQueryRequest, clearQueryCachePrefixes } from './outboundFilter'
import type { AAPIDataProvider } from './AAPIDataProvider'
import { RequestProvider } from '../RequestProvider/RequestProvider'

/**
 * API-based Server-side Tree Data Provider
 * 
 * Extends CTreeServerDataProvider with:
 * - API URL configuration
 * - Request management (caching, deduplication)
 * - Automatic tree parameter serialization in query
 */
export class CAPITreeServerDataProvider<TRow = TDataRow> extends CTreeServerDataProvider<TRow> implements AAPIDataProvider<TRow> {

	apiUrl: string = ""
	queryUrl?: string
	queryMethod?: TQueryTransportMethod
	filterTransport?: TFilterTransportMode
	queryLengthThreshold?: number
	requestProvider: RequestProvider = new RequestProvider()
	cacheStrategy: ECacheStrategy | null = null
	cacheLifetime: number = 0
	refreshOnMutation: boolean | undefined = true // Default true for server
	/** Incremented on every new request; stale onDataReceived callbacks are discarded. */
	private _requestGeneration: number = 0

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		if (options?.cacheStrategy) this.cacheStrategy = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime = options.cacheLifetime
		if (options?.refreshOnMutation !== undefined) this.refreshOnMutation = options.refreshOnMutation
		if (options?.queryUrl) this.queryUrl = options.queryUrl
		if (options?.queryMethod) this.queryMethod = options.queryMethod
		if (options?.filterTransport) this.filterTransport = options.filterTransport
		if (options?.queryLengthThreshold !== undefined) this.queryLengthThreshold = options.queryLengthThreshold
		if (options?.encryption) {
			this.encryption = options.encryption
			this.requestProvider.setEncryption(options.encryption)
		}

		this.requestProvider.onDataReceived((data: unknown, generation?: number) => {
			// Discard stale responses: a newer request already fired.
			if (generation !== undefined && generation !== this._requestGeneration) return
			if (data) {
				if (this.encryption?.enabled) {
					// Redundant double-decryption prevention: when encryption is enabled,
					// decryption and page data assignment are handled centrally by loadPageData()
					// to prevent strict-mode decryption violations.
					return
				}
				const record = typeof data === 'object' ? (data as { rows?: TRow[]; rowCount?: number }) : null
				const rows = (record?.rows ?? data) as TRow[]
				this.pageData = rows
				if (record?.rowCount !== undefined) {
					this.rowCount = record.rowCount
				}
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

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		if (hardRefresh) {
			await clearQueryCachePrefixes(this.requestProvider, this.apiUrl, this.queryUrl, this.context)
		}
		this._invalidateRangeCache()
		this._invalidateVerifiedStream()
		this._invalidateUnpaginatedData()
		await this.loadPageData(hardRefresh ? { disableCache: true } : undefined)
	}

	async refreshData(options?: { disableCache?: boolean }): Promise<void> {
		await this.refresh(options?.disableCache ?? false)
	}

	async setAPIUrl(url: string) {
		this._invalidateUnpaginatedData()
		this.apiUrl = url
		if (!this.contextKey) {
			this.setContextKey(url)
		}
		if (this.cacheStrategy) this.requestProvider.setCacheProvider(this.cacheStrategy)
		if (this.cacheLifetime) this.requestProvider.setCacheLifetime(this.cacheLifetime)

		await this.setPageDataHandler(
			async (
				currentPage: number,
				pageSize: number,
				filter: IDataFilter | null,
				sortList: IDataSort[],
				treeParams: {
					expandedNodes: (string | number)[] | Set<string | number>,
					parentKey: string,
					idKey: string,
					paginateBy: TreePaginationMode,
					expandedByDefault: boolean
				},
				options?: { disableCache?: boolean; signal?: AbortSignal; sideChannel?: boolean }
			): Promise<IDataResult<TRow>> => {
				const isSideChannel = Boolean(options?.sideChannel)
				const generation = isSideChannel ? undefined : ++this._requestGeneration
				const hasEncryptedQuery = hasEncryptedOutboundQuery(filter, sortList, this.encryption)
				const outboundFilter = filter && filter.active !== false
					? await prepareOutboundFilter(filter, this.encryption)
					: undefined
				const outboundSortList = sortList && sortList.length > 0
					? prepareOutboundSortList(sortList, this.encryption)
					: sortList
				const expandedNodesList = Array.from(treeParams.expandedNodes)
				// Send all parameters to server for server-side tree pagination
				const queryParams: Record<string, unknown> = {
					pageNumber: currentPage,
					pageSize: pageSize,
					sortList: outboundSortList,
					// Tree-specific params for server-side processing
					expandedNodes: JSON.stringify(expandedNodesList),
					parentKey: treeParams.parentKey,
					idKey: treeParams.idKey,
					paginateBy: treeParams.paginateBy,
					expandedByDefault: treeParams.expandedByDefault
				}
				if (outboundFilter !== undefined) {
					queryParams.filter = outboundFilter
				}
				const target = resolveOutboundQueryRequest({
					apiUrl: this.apiUrl,
					queryUrl: this.queryUrl,
					queryParams,
					postBodyParams: {
						...queryParams,
						expandedNodes: expandedNodesList
					},
					queryMethod: this.queryMethod,
					filterTransport: this.filterTransport,
					queryLengthThreshold: this.queryLengthThreshold,
					hasEncryptedQuery
				})
				const result = await this.requestProvider.registerRequest<IDataResult<TRow>>(target.url, {
					...target.requestOptions,
					deduplicate: this.deduplicate,
					context: this.context ?? undefined,
					disableCache: options?.disableCache,
					signal: options?.signal,
					skipDecryption: Boolean(this.encryption?.enabled),
					_generation: generation,
					sideChannel: isSideChannel
				})
				// If a newer request overtook us, return empty so the provider
				// ignores this stale result (onDataReceived will also discard it).
				if (!isSideChannel && generation !== this._requestGeneration) return { rows: [], rowCount: 0 } as IDataResult<TRow>
				return result
			}
		)
	}

	async delete(items: TRow[]): Promise<void> {
		if (!this.apiUrl) return
		if (!items || items.length === 0) return

		const ids = items.map(i => (i as Record<string, unknown>)[this.idKey] ?? (i as Record<string, unknown>).id)

		// Use RequestProvider for the delete request
		await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'DELETE',
			body: { id: ids },
			context: this.context ?? undefined
		})
		this._invalidateUnpaginatedData()

		if (this.refreshOnMutation !== false) {
			// Clear client-side cache for this resource to ensure consistency (e.g. other pages/filters)
			await clearQueryCachePrefixes(this.requestProvider, this.apiUrl, this.queryUrl, this.context)

			// Trigger reload which calls the setPageDataHandler defined above
			// Disable cache to ensure fresh data
			await this.refresh(true)
		}
	}

	async create(item: TRow): Promise<void> {
		if (!this.apiUrl) return
		await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'POST',
			body: item,
			context: this.context ?? undefined
		})
		this._invalidateUnpaginatedData()
		if (this.refreshOnMutation !== false) {
			await clearQueryCachePrefixes(this.requestProvider, this.apiUrl, this.queryUrl, this.context)
			await this.refresh(true)
		}
	}

	async update(item: TRow): Promise<void> {
		if (!this.apiUrl) return
		await this.requestProvider.registerRequest(this.apiUrl, {
			method: 'PUT',
			body: item,
			context: this.context ?? undefined
		})
		this._invalidateUnpaginatedData()
		if (this.refreshOnMutation !== false) {
			await clearQueryCachePrefixes(this.requestProvider, this.apiUrl, this.queryUrl, this.context)
			await this.refresh(true)
		}
	}
}
