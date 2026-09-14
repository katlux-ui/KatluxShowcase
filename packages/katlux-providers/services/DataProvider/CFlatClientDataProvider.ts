import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataProviderOptions } from '../types'
import { filterData } from '../utils/filterLogic'
import { sortData } from '../utils/sortLogic'

export class CFlatClientDataProvider<TRow = TDataRow> extends ADataProvider<TRow> {
	allData: TRow[] = []
	filteredData: TRow[] = []

	constructor(options?: IDataProviderOptions) {
		super(options)
	}

	setData(data: TRow[]) {
		this.allData = Array.isArray(data) ? data : []
		this.loadPageData()
	}

	async refreshData(options?: { disableCache?: boolean }): Promise<void> {
		await this.loadPageData()
	}

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		await this.refreshData({ disableCache: hardRefresh })
	}

	async loadPageData(): Promise<void> {
		this.batchUpdates(() => {
			this.loading = true
			this.error = null
			try {
				// Apply filters
				if (!this.filter) {
					this.filteredData = this.allData
				} else {
					const { results } = filterData(this.allData, this.filter)
					this.filteredData = results as TRow[]
				}
				this.rowCount = this.filteredData.length

				// Apply sort
				if (this.sortList.length > 0) {
					this.filteredData = sortData(this.sortList, this.filteredData as unknown as TDataRow[]) as TRow[]
				}

				// Apply pagination (pageSize <= 0 means no pagination)
				if (this.pageSize <= 0) {
					this.pageData = this.filteredData
				} else {
					const startIndex = (this.currentPage - 1) * this.pageSize
					const endIndex = startIndex + this.pageSize
					this.pageData = this.filteredData.slice(startIndex, endIndex)
				}
			} catch (err) {
				this.error = err
				console.warn('[Katlux Providers] CFlatClientDataProvider loadPageData error', err)
			} finally {
				this.loading = false
				this.initialLoad = false
			}
		})
	}
}
