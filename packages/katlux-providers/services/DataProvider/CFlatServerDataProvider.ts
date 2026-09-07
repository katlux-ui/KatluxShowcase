import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataResult, TPageDataHandler, IDataFilter, IDataSort, IDataProviderOptions } from '../types'
import { getNuxtData, getAsyncData } from '@katlux/providers/nuxtAppCompat'
import { CompatRef } from '../utils/compatRef'

export class CFlatServerDataProvider extends ADataProvider {
	pageDataHandler: CompatRef<TPageDataHandler> = new CompatRef<TPageDataHandler>(
		(_currentPage: number, _pageSize: number, _filter: IDataFilter, _sortList: IDataSort[]): IDataResult | Promise<IDataResult> => {
			return {
				rows: [],
				rowCount: 0
			}
		}
	)
	contextKey: CompatRef<string> = new CompatRef<string>("")
	initialLoad: CompatRef<boolean> = new CompatRef<boolean>(true)

	private latestRequestId = 0
	private abortController: AbortController | null = null

	constructor(options?: IDataProviderOptions) {
		super(options)
	}

	setContextKey(key: string) {
		this.contextKey.value = key
	}

	async setPageDataHandler(handler: TPageDataHandler) {
		this.pageDataHandler.value = handler
		await this.loadPageData()
	}

	async loadPageData(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<void> {
		if (!this.pageDataHandler.value || (!this.SSR.value && typeof window === 'undefined' && (import.meta as any)?.server)) return

		// Abort previous in-flight request
		if (this.abortController) {
			this.abortController.abort()
		}
		this.abortController = new AbortController()
		const currentSignal = this.abortController.signal
		const requestId = ++this.latestRequestId

		this.loading.value = true
		this.error.value = null

		// Stable key generation for Nuxt hydration
		const stableStringify = (val: any) => JSON.stringify(val === undefined ? "" : val)
		const key = [
			this.contextKey.value,
			this.currentPage.value,
			this.pageSize.value,
			stableStringify(this.filter.value),
			stableStringify(this.sortList.value)
		].join('-')

		const fetchOptions = { ...options, signal: options?.signal || currentSignal }
		const fetcher = async () => await this.pageDataHandler.value(
			this.currentPage.value,
			this.pageSize.value,
			this.filter.value as IDataFilter,
			this.sortList.value as IDataSort[],
			fetchOptions
		)

		try {
			// Check existing data from SSR payload first (if SSR enabled)
			if (!options?.disableCache && this.SSR.value && this.contextKey.value && this.initialLoad.value) {
				const { data } = getNuxtData(key, this.nuxtApp)
				if (data && (data.value || data)) {
					const result = (data.value || data) as IDataResult
					if (requestId !== this.latestRequestId) return
					this.pageData.value = result.rows || []
					this.rowCount.value = result.rowCount ?? 0
					this.initialLoad.value = false
					return
				}
			}

			// SSR hydration fetch
			if (this.SSR.value && this.contextKey.value && !options?.disableCache && ((import.meta as any)?.server || this.initialLoad.value)) {
				const { data } = await getAsyncData<IDataResult>(key, fetcher, this.nuxtApp)
				if (data && (data.value || data)) {
					const result = (data.value || data) as IDataResult
					if (requestId !== this.latestRequestId) return
					this.pageData.value = result.rows || []
					this.rowCount.value = result.rowCount ?? 0
					this.initialLoad.value = false
					return
				}
			}

			// Standard fetch execution
			const returnedData: IDataResult = await fetcher()

			// Discard stale out-of-order responses
			if (requestId !== this.latestRequestId) return

			if (returnedData) {
				this.pageData.value = returnedData.rows || []
				this.rowCount.value = returnedData.rowCount ?? 0
			}
			this.initialLoad.value = false
		} catch (err: any) {
			if (err?.name === 'AbortError') return
			if (requestId === this.latestRequestId) {
				this.error.value = err
				this.initialLoad.value = false
			}
		} finally {
			if (requestId === this.latestRequestId) {
				this.loading.value = false
				this.notify()
			}
		}
	}

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		await this.loadPageData(hardRefresh ? { disableCache: true } : undefined)
	}
}
