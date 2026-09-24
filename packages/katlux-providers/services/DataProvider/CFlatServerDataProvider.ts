import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataResult, TPageDataHandler, IDataFilter, IDataSort, IDataProviderOptions } from '../types'
import { getSSRData, fetchWithSSR } from '../hydration'
import { normalizeDataResult } from '../utils/dataHelper'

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

	private latestRequestId = 0
	private abortController: AbortController | null = null

	constructor(options?: IDataProviderOptions) {
		super(options)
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
					this.batchUpdates(() => {
						this.pageData = normalized.rows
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
					this.batchUpdates(() => {
						this.pageData = normalized.rows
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
				this.batchUpdates(() => {
					if (normalized) {
						this.pageData = normalized.rows
						this.rowCount = normalized.rowCount
					} else {
						this.pageData = returnedData.rows || []
						this.rowCount = returnedData.rowCount ?? 0
					}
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

	override cancelPending(): void {
		super.cancelPending()
		if (this.abortController) {
			this.abortController.abort()
			this.abortController = null
		}
	}
}
