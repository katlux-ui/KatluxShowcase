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
	}

	clearEncryption(): void {
		if (this.encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = undefined
	}

	setContextKey(key: string) {
		this.contextKey = key
	}

	async setPageDataHandler(handler: TTreePageDataHandler<TRow>) {
		this.pageDataHandler = handler
		await this.loadPageData()
	}

	private latestRequestId = 0
	private abortController: AbortController | null = null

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
		await this.loadPageData(hardRefresh ? { disableCache: true } : undefined)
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
