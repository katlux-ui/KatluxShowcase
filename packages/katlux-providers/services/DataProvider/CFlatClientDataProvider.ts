import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataProviderOptions, IDataFilter, IDataSort } from '../types'
import { filterData } from '../utils/filterLogic'
import { sortData } from '../utils/sortLogic'

export class CFlatClientDataProvider<TRow = TDataRow> extends ADataProvider<TRow> {
	private _allData: TRow[] = []
	filteredData: TRow[] = []

	// Reference map array holding active sorted & filtered row references
	private _rowMap: TRow[] = []
	private _filterDirty: boolean = true
	private _sortDirty: boolean = true

	constructor(options?: IDataProviderOptions) {
		super(options)
	}

	get allData(): TRow[] {
		return this._allData
	}

	set allData(data: TRow[]) {
		this._allData = Array.isArray(data) ? data : []
		this._filterDirty = true
		this._sortDirty = true
	}

	get rowMap(): readonly TRow[] {
		return this._rowMap
	}

	setData(data: TRow[]) {
		this.allData = Array.isArray(data) ? data : []
		this.loadPageData()
	}

	protected override onFilterUpdated(): void {
		this._filterDirty = true
		this._sortDirty = true
	}

	protected override onSortUpdated(): void {
		this._sortDirty = true
	}

	override setFilter(filter: IDataFilter | null, immediate: boolean = false) {
		this._filterDirty = true
		this._sortDirty = true
		super.setFilter(filter, immediate)
	}

	override setSortList(sortList: IDataSort[], immediate: boolean = false) {
		this._sortDirty = true
		super.setSortList(sortList, immediate)
	}

	/**
	 * Explicitly rebuilds the reference map array if row properties inside allData were mutated in-place.
	 */
	updateMap(): void {
		this._filterDirty = true
		this._sortDirty = true
		this.loadPageData()
	}

	async refreshData(options?: { disableCache?: boolean }): Promise<void> {
		this._filterDirty = true
		this._sortDirty = true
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
				// 1. Update filter if dirty
				if (this._filterDirty) {
					if (!this.filter || !this.filter.active) {
						this.filteredData = this.allData
					} else {
						const { results } = filterData(this.allData, this.filter)
						this.filteredData = results as TRow[]
					}
					this.rowCount = this.filteredData.length
					this._filterDirty = false
					this._sortDirty = true
				}

				// 2. Update sort & map array if dirty
				if (this._sortDirty) {
					if (this.sortList.length > 0) {
						this._rowMap = sortData(this.sortList, this.filteredData as unknown as TDataRow[]) as TRow[]
					} else {
						this._rowMap = this.filteredData
					}
					this._sortDirty = false
				}

				// 3. Serve a portion of the map array for the requested page
				if (this.pageSize <= 0) {
					this.pageData = this._rowMap
				} else {
					const startIndex = (this.currentPage - 1) * this.pageSize
					const endIndex = startIndex + this.pageSize
					this.pageData = this._rowMap.slice(startIndex, endIndex)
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
