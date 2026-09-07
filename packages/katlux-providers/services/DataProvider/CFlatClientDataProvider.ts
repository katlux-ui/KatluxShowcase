import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataProviderOptions } from '../types'
import { filterData } from '../utils/filterLogic'
import { sortData } from '../utils/sortLogic'
import { CompatArray } from '../utils/compatRef'

export class CFlatClientDataProvider extends ADataProvider {
	allData: CompatArray<TDataRow> = new CompatArray<TDataRow>()
	filteredData: CompatArray<TDataRow> = new CompatArray<TDataRow>()

	constructor(options?: IDataProviderOptions) {
		super(options)
	}

	setData(data: TDataRow[]) {
		this.allData.value = [...data]
		this.loadPageData()
	}

	async refreshData(options?: { disableCache?: boolean }): Promise<void> {
		await this.loadPageData()
	}

	override async refresh(hardRefresh: boolean = false): Promise<void> {
		await this.refreshData({ disableCache: hardRefresh })
	}

	async loadPageData(): Promise<void> {
		this.loading.value = true
		this.error.value = null
		try {
			// Apply filters
			if (!this.filter.value) {
				this.filteredData.value = [...this.allData.value]
			} else {
				const { results } = filterData(this.allData.value, this.filter.value)
				this.filteredData.value = results
			}
			this.rowCount.value = this.filteredData.value.length

			// Apply sort
			if (this.sortList.value.length > 0) {
				this.filteredData.value = sortData(this.sortList.value, this.filteredData.value)
			}

			// Apply pagination (pageSize <= 0 means no pagination)
			if (this.pageSize.value <= 0) {
				this.pageData.value = [...this.filteredData.value]
			} else {
				const startIndex = (this.currentPage.value - 1) * this.pageSize.value
				const endIndex = startIndex + this.pageSize.value
				this.pageData.value = this.filteredData.value.slice(startIndex, endIndex)
			}
		} catch (err) {
			this.error.value = err
			console.warn('[Katlux Providers] CFlatClientDataProvider loadPageData error', err)
		} finally {
			this.loading.value = false
			this.initialLoad.value = false
			this.notify()
		}
	}
}
