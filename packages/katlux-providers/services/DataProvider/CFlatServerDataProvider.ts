import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataResult, TPageDataHandler, IDataFilter, IDataSort, IDataProviderOptions, IProviderEncryptionOptions } from '../types'
import { getSSRData, fetchWithSSR } from '../hydration'
import { normalizeDataResult } from '../utils/dataHelper'
import { clearCachedCipherProvider, decryptPageRows } from './encryptionHelpers'

export class CFlatServerDataProvider<TRow = TDataRow> extends ADataProvider<TRow> {
	pageDataHandler: TPageDataHandler<TRow> = (
		_currentPage: number,
		_pageSize: number,
		_filter: IDataFilter,
		_sortList: IDataSort[]
	): IDataResult<TRow> | Promise<IDataResult<TRow>> => {
		return {
			rows: [],
			rowCount: 0
		}
	}
	contextKey: string = ""
	encryption?: IProviderEncryptionOptions
	protected _allData: TRow[] = []
	protected _isAccumulating: boolean = false
	protected _inFlightLoadMore: boolean = false

	get allData(): TRow[] {
		return this._allData
	}
	set allData(val: TRow[]) {
		this._allData = Array.isArray(val) ? val : []
	}

	private latestRequestId = 0
	private abortController: AbortController | null = null

	constructor(options?: IDataProviderOptions) {
		super(options)
		if (options?.encryption) {
			this.encryption = options.encryption
		}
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

	async setPageDataHandler(handler: TPageDataHandler<TRow>) {
		this.pageDataHandler = handler
		await this.loadPageData()
	}

	async loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<void> {
		if (!this.pageDataHandler || (!this.SSR && typeof window === 'undefined' && (import.meta as any)?.server)) return

		// Abort previous in-flight request
		if (this.abortController) {
			this.abortController.abort()
		}
		this.abortController = new AbortController()
		const currentSignal = this.abortController.signal
		const requestId = ++this.latestRequestId

		this.loading = true
		this.error = null

		// Stable key generation for SSR hydration
		const stableStringify = (val: any) => JSON.stringify(val === undefined ? "" : val)
		const key = [
			this.contextKey,
			this.currentPage,
			this.pageSize,
			stableStringify(this.filter),
			stableStringify(this.sortList)
		].join('-')

		const fetchOptions = { ...options, signal: options?.signal || currentSignal }
		const fetcher = async () => await this.pageDataHandler(
			this.currentPage,
			this.pageSize,
			this.filter as IDataFilter,
			this.sortList as IDataSort[],
			fetchOptions
		)

		try {
			// Check existing data from SSR payload first (if SSR enabled)
			if (!options?.disableCache && this.SSR && this.contextKey && this.initialLoad) {
				const result = getSSRData<any>(key, this.context)
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					if (requestId !== this.latestRequestId) return
					let rows: TRow[] = normalized.rows
					if (this.encryption?.enabled && rows && rows.length > 0) {
						const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, undefined, this.idKey)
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

			// SSR hydration fetch
			if (this.SSR && this.contextKey && !options?.disableCache && (typeof window === 'undefined' || this.initialLoad)) {
				const result = await fetchWithSSR<any>(key, fetcher, this.context)
				const normalized = normalizeDataResult<TRow>(result)
				if (normalized) {
					if (requestId !== this.latestRequestId) return
					let rows: TRow[] = normalized.rows
					if (this.encryption?.enabled && rows && rows.length > 0) {
						const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, undefined, this.idKey)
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

			// Standard fetch execution
			const returnedData: any = await fetcher()

			// Discard stale out-of-order responses
			if (requestId !== this.latestRequestId) return

			if (returnedData) {
				const normalized = normalizeDataResult<TRow>(returnedData)
				let rows: TRow[] = normalized ? normalized.rows : (returnedData.rows || [])
				const rowCount: number = normalized ? normalized.rowCount : (returnedData.rowCount ?? 0)

				if (this.encryption?.enabled && rows && rows.length > 0) {
					const { rows: decRows, decrypted } = await decryptPageRows(rows, this.encryption, undefined, this.idKey)
					if (decrypted) rows = decRows
				}

				if (this._isAccumulating) {
					const idKey = this.idKey || 'id'
					const existingIds = new Set(
						this._allData
							.map(r => (r && typeof r === 'object' ? (r as Record<string, unknown>)[idKey] : undefined))
							.filter(id => id !== undefined && id !== null)
					)
					const uniqueIncoming = existingIds.size > 0
						? rows.filter((r: any) => {
							const id = r && typeof r === 'object' ? (r as Record<string, unknown>)[idKey] : undefined
							return id === undefined || id === null || !existingIds.has(id)
						})
						: rows
					this._allData = [...this._allData, ...uniqueIncoming]
					this.batchUpdates(() => {
						this.pageData = this._allData
						this.rowCount = rowCount
						this.initialLoad = false
					})
				} else {
					this._allData = rows
					this.batchUpdates(() => {
						this.pageData = rows
						this.rowCount = rowCount
						this.initialLoad = false
					})
				}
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

	override get hasMore(): boolean {
		if (this._rowCount <= 0) return false
		if (this._allData.length > 0) {
			return this._allData.length < this._rowCount
		}
		return (this._currentPage * this._pageSize) < this._rowCount
	}

	override async loadMore(): Promise<void> {
		if (!this.hasMore || this.loading || this._inFlightLoadMore) return
		this._inFlightLoadMore = true
		this._isAccumulating = true
		try {
			await this.setCurrentPage(this.currentPage + 1)
		} finally {
			this._isAccumulating = false
			this._inFlightLoadMore = false
		}
	}

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		await this.loadPageData(hardRefresh ? { disableCache: true } : undefined)
	}

	override cancelPending(): void {
		super.cancelPending()
		if (this.abortController) {
			this.abortController.abort()
			this.abortController = null
		}
	}
}
