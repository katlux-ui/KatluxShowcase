import { ADataProvider } from './ADataProvider'
import type {
	IDataResult,
	IDataFilter,
	IDataSort,
	ITreeDataProviderOptions,
	TreePaginationMode,
	TTreePageDataHandler,
	TDataRow,
	ITreeDataProvider,
	IProviderEncryptionOptions
} from '../types'
import { getSSRData, fetchWithSSR } from '../hydration'
import { normalizeDataResult } from '../utils/dataHelper'
import { clearCachedCipherProvider, decryptPageRows } from './encryptionHelpers'

/**
 * Server-side Tree Data Provider
 * 
 * Key difference from CTreeClientDataProvider:
 * - Tree structure, visibility, and pagination are handled SERVER-SIDE
 * - Client only sends expanded state to server
 * - Server returns already-paginated visible rows with __treeNode metadata
 * - No allData - server handles everything
 */
export class CTreeServerDataProvider<TRow = TDataRow> extends ADataProvider<TRow> implements ITreeDataProvider<TRow> {
	// Tree configuration (sent to server)
	parentKey: string = 'parentId'
	override idKey: string = 'id'
	expandedByDefault: boolean = false
	paginateBy: TreePaginationMode = 'all'

	// Tree state - toggled nodes (sent to server for visibility calculation)
	expandedNodes: Set<string | number> = new Set()

	// Server-side data handler
	pageDataHandler: TTreePageDataHandler<TRow> | null = null
	contextKey: string = ""
	encryption?: IProviderEncryptionOptions

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		this.expandedNodes = new Set()
		this.pageDataHandler = null
		this.contextKey = ""

		if (options?.parentKey) this.parentKey = options.parentKey
		if (options?.idKey) this.idKey = options.idKey
		if (options?.expandedByDefault !== undefined) this.expandedByDefault = options.expandedByDefault
		if (options?.paginateBy) this.paginateBy = options.paginateBy
		if (options?.encryption) this.encryption = options.encryption
	}

	setEncryption(encryption?: IProviderEncryptionOptions): void {
		if (this.encryption && this.encryption !== encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = encryption
		this._invalidateRangeCache()
	}

	clearEncryption(): void {
		if (this.encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = undefined
		this._invalidateRangeCache()
	}

	setContextKey(key: string) {
		this.contextKey = key
	}

	async setPageDataHandler(handler: TTreePageDataHandler<TRow>) {
		this.pageDataHandler = handler
		this._invalidateRangeCache()
		await this.loadPageData()
	}

	private latestRequestId = 0
	private abortController: AbortController | null = null
	private _rangeCache = new Map<number, TRow[]>()
	private _rangeCacheSignature: string | null = null
	private _inFlightRangePages = new Map<number, Promise<TRow[]>>()

	protected _invalidateRangeCache(): void {
		this._rangeCache.clear()
		this._inFlightRangePages.clear()
		this._rangeCacheSignature = null
	}

	protected override _querySignature(): string {
		const expandedArray = Array.from(this.expandedNodes).sort()
		return `${super._querySignature()}|${JSON.stringify(expandedArray)}|${this.paginateBy}`
	}

	/**
	 * Load page data from server
	 * Server handles tree building, visibility, and pagination
	 */
	async loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<void> {
		if (!this.pageDataHandler || (!this.SSR && typeof window === 'undefined' && (import.meta as any)?.server)) return
		const promise = this._runLoadPageData(options)
		this._activePageLoad = promise
		try {
			await promise
		} finally {
			if (this._activePageLoad === promise) {
				this._activePageLoad = null
			}
		}
	}

	private async _runLoadPageData(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<void> {
		if (!this.pageDataHandler) return
		this._invalidateRangeCache()

		// Abort previous in-flight request
		if (this.abortController) {
			this.abortController.abort()
		}
		this.abortController = new AbortController()
		const currentSignal = this.abortController.signal
		const requestId = ++this.latestRequestId

		this.loading = true
		this.error = null

		const stableStringify = (val: any) => JSON.stringify(val === undefined ? "" : val)
		const expandedArray = Array.from(this.expandedNodes).sort()
		const key = [
			this.contextKey,
			this.currentPage,
			this.pageSize,
			stableStringify(this.filter),
			stableStringify(this.sortList),
			JSON.stringify(expandedArray),
			this.paginateBy
		].join('-')

		const treeParams = {
			expandedNodes: this.expandedNodes,
			parentKey: this.parentKey,
			idKey: this.idKey,
			paginateBy: this.paginateBy,
			expandedByDefault: this.expandedByDefault
		}

		const fetchOptions = { ...options, signal: options?.signal || currentSignal }
		const fetcher = async () => await this.pageDataHandler!(
			this.currentPage,
			this.pageSize,
			this.filter,
			this.sortList as IDataSort[],
			treeParams,
			fetchOptions
		)

		try {
			if (!options?.disableCache && this.SSR && this.contextKey && this.initialLoad) {
				const result = getSSRData<any>(key, this.context)
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					if (requestId !== this.latestRequestId) return
					let rows = normalized.rows
					if (this.encryption?.enabled && rows && rows.length > 0) {
						const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as any).apiUrl || this.contextKey, this.idKey)
						if (decrypted) rows = decRows
					}
					this.batchUpdates(() => {
						this.pageData = rows
						this.rowCount = normalized.rowCount
						this.initialLoad = false
					})
					return
				}
			}

			if (this.SSR && this.contextKey && !options?.disableCache && (typeof window === 'undefined' || this.initialLoad)) {
				const result = await fetchWithSSR<any>(key, fetcher, this.context)
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					if (requestId !== this.latestRequestId) return
					let rows = normalized.rows
					if (this.encryption?.enabled && rows && rows.length > 0) {
						const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as any).apiUrl || this.contextKey, this.idKey)
						if (decrypted) rows = decRows
					}
					this.batchUpdates(() => {
						this.pageData = rows
						this.rowCount = normalized.rowCount
						this.initialLoad = false
					})
					return
				}
			}

			const returnedData: any = await fetcher()
			if (requestId !== this.latestRequestId) return

			if (returnedData) {
				const normalized = normalizeDataResult<TRow>(returnedData)
				let rows: TRow[] = normalized ? normalized.rows : (returnedData.rows || [])
				const rowCount: number = normalized ? normalized.rowCount : (returnedData.rowCount ?? 0)

				if (this.encryption?.enabled && rows && rows.length > 0) {
					const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as any).apiUrl || this.contextKey, this.idKey)
					if (decrypted) rows = decRows
				}

				this.batchUpdates(() => {
					this.pageData = rows
					this.rowCount = rowCount
					this.initialLoad = false
				})
			} else {
				this.initialLoad = false
			}
		} catch (err: any) {
			const isAbort = err?.name === 'AbortError' || err?.cause?.name === 'AbortError' || err?.message?.toLowerCase().includes('abort')
			if (isAbort) return
			if (requestId === this.latestRequestId) {
				this.error = err
				this.initialLoad = false
			}
		} finally {
			if (requestId === this.latestRequestId) {
				this.loading = false
				this.initialLoad = false
				this.notify()
			}
		}
	}

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		this._invalidateRangeCache()
		await this.loadPageData(hardRefresh ? { disableCache: true } : undefined)
	}

	override async resolveRangeRows(startIndex: number, endIndex: number): Promise<TRow[]> {
		if (endIndex <= startIndex || startIndex < 0) return []
		if (this._rowCount > 0 && startIndex >= this._rowCount) return []
		if (this._pageSize <= 0 || !this.pageDataHandler) {
			return super.resolveRangeRows(startIndex, endIndex)
		}
		if (!this.SSR && typeof window === 'undefined' && (import.meta as any)?.server) return []

		const effectiveEnd = this._rowCount > 0 ? Math.min(endIndex, this._rowCount) : endIndex
		if (effectiveEnd <= startIndex) return []

		const sig = this._querySignature()
		if (this._rangeCacheSignature !== sig) {
			this._rangeCache.clear()
			this._inFlightRangePages.clear()
			this._rangeCacheSignature = sig
		}

		const ps = this._pageSize
		const startPage = Math.floor(startIndex / ps) + 1
		const endPage = Math.floor((effectiveEnd - 1) / ps) + 1

		const fetchPage = async (page: number): Promise<TRow[]> => {
			if (this._rangeCache.has(page)) {
				return this._rangeCache.get(page)!
			}
			const pStart = (page - 1) * ps
			const pEnd = this._rowCount > 0 ? Math.min(pStart + ps, this._rowCount) : pStart + ps
			if (
				(this._loadedQuerySignature === null || this._loadedQuerySignature === sig) &&
				this.pageData.length >= pEnd &&
				(page === 1 || (this._loadedThroughPage !== null && page <= this._loadedThroughPage))
			) {
				const existing = this.pageData.slice(pStart, pEnd)
				if (existing.length > 0 && existing.every(r => r !== undefined)) {
					this._rangeCache.set(page, existing)
					return existing
				}
			}
			if (this._inFlightRangePages.has(page)) {
				return this._inFlightRangePages.get(page)!
			}
			const promise = (async () => {
				const rows = await this.fetchPageForLoadMore(page)
				if (this._querySignature() !== sig || this._rangeCacheSignature !== sig) {
					return []
				}
				this._rangeCache.set(page, rows)
				return rows
			})().finally(() => {
				if (this._inFlightRangePages.get(page) === promise) {
					this._inFlightRangePages.delete(page)
				}
			})
			this._inFlightRangePages.set(page, promise)
			return promise
		}

		const pageResults = await Promise.all(
			Array.from({ length: endPage - startPage + 1 }, (_, idx) => fetchPage(startPage + idx))
		)

		const collected: TRow[] = []
		for (let i = 0; i < pageResults.length; i++) {
			const page = startPage + i
			const pageRows = pageResults[i]
			const pageStartIdx = (page - 1) * ps
			for (let j = 0; j < pageRows.length; j++) {
				const absIdx = pageStartIdx + j
				if (absIdx >= startIndex && absIdx < effectiveEnd) {
					collected.push(pageRows[j])
				}
			}
		}
		return collected
	}

	protected override async fetchPageForLoadMore(page: number): Promise<TRow[]> {
		if (!this.pageDataHandler || (!this.SSR && typeof window === 'undefined' && (import.meta as any)?.server)) return []
		const treeParams = {
			expandedNodes: this.expandedNodes,
			parentKey: this.parentKey,
			idKey: this.idKey,
			paginateBy: this.paginateBy,
			expandedByDefault: this.expandedByDefault
		}
		const returnedData: any = await this.pageDataHandler(
			page,
			this.pageSize,
			this.filter,
			this.sortList as IDataSort[],
			treeParams,
			{ sideChannel: true }
		)
		if (!returnedData) return []
		const normalized = normalizeDataResult<TRow>(returnedData)
		let rows: TRow[] = normalized ? normalized.rows : (returnedData.rows || [])
		if (this.encryption?.enabled && rows && rows.length > 0) {
			const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, (this as any).apiUrl || this.contextKey, this.idKey)
			if (decrypted) rows = decRows
		}
		return rows
	}

	override cancelPending(): void {
		super.cancelPending()
		if (this.abortController) {
			this.abortController.abort()
			this.abortController = null
		}
	}

	// ============================================
	// Expand/Collapse API
	// ============================================

	toggleNode(nodeId: string | number): void {
		if (this.expandedNodes.has(nodeId)) {
			this.expandedNodes.delete(nodeId)
		} else {
			this.expandedNodes.add(nodeId)
		}
		if (this.pageDataHandler && !this.initialLoad) {
			this.loadPageData()
		} else {
			this.notify()
		}
	}

	expand(nodeId: string | number): void {
		this.expandedNodes.add(nodeId)
		if (this.pageDataHandler && !this.initialLoad) {
			this.loadPageData()
		} else {
			this.notify()
		}
	}

	collapse(nodeId: string | number): void {
		this.expandedNodes.delete(nodeId)
		if (this.pageDataHandler && !this.initialLoad) {
			this.loadPageData()
		} else {
			this.notify()
		}
	}

	collapseAll(): void {
		this.expandedNodes.clear()
		if (this.pageDataHandler && !this.initialLoad) {
			this.loadPageData()
		} else {
			this.notify()
		}
	}

	isExpanded(nodeId: string | number): boolean {
		const isToggled = this.expandedNodes.has(nodeId)
		return this.expandedByDefault ? !isToggled : isToggled
	}
}
