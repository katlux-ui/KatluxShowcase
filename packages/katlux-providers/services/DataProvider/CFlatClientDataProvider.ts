import { AEncryptedClientProvider } from './AEncryptedClientProvider'
import type { TDataRow, IDataProviderOptions, IDataFilter, IDataSort } from '../types'
import { isDataEncrypted, type ISetDataChunkedOptions } from './encryptionHelpers'
import { filterData } from '../utils/filterLogic'
import { sortData } from '../utils/sortLogic'

export class CFlatClientDataProvider<TRow = TDataRow> extends AEncryptedClientProvider<TRow> {
	private _allData: TRow[] = []
	filteredData: TRow[] = []

	// Reference map array holding active sorted & filtered row references
	protected _rowMap: TRow[] = []
	protected _filterDirty: boolean = true
	protected _sortDirty: boolean = true
	protected _activeFilterEvaluator: ((row: any) => boolean) | null = null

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

	override setData(data: TRow[]): Promise<void> | void {
		if (!this.isEncryptionEnabled) {
			this.allData = Array.isArray(data) ? data : []
			this.loadPageData()
			return
		}
		return this._setDataEncrypted(data)
	}

	protected async _setDataEncrypted(data: TRow[]): Promise<void> {
		this.loading = true
		try {
			const rows = Array.isArray(data) ? data : []
			const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, rows)
			if (isPreEnc) {
				this.allData = rows
				if (this.searchIndex) {
					await this.indexPreEncryptedRows(rows)
				}
				await this.loadPageData()
				return
			}
			const encryptedRows = await this.encryptRows(rows)
			this.allData = encryptedRows
			await this.loadPageData()
		} catch (err) {
			this.error = err
			console.warn('[Katlux Providers] CFlatClientDataProvider encryption error', err)
		} finally {
			this.loading = false
		}
	}

	override async setDataChunked(data: TRow[], options?: ISetDataChunkedOptions): Promise<void> {
		if (!this.isEncryptionEnabled) {
			const ret = this.setData(data)
			if (ret instanceof Promise) await ret
			options?.onProgress?.({ processed: data.length, total: data.length, percent: 100 })
			return
		}
		this.loading = true
		try {
			const rows = Array.isArray(data) ? data : []
			const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, rows)
			if (isPreEnc) {
				this.allData = rows
				if (this.searchIndex) {
					await this.indexPreEncryptedRows(rows)
				}
				options?.onProgress?.({ processed: rows.length, total: rows.length, percent: 100 })
				await this.loadPageData()
				return
			}
			const encryptedRows = await this.encryptRowsChunked(rows, options)
			this.allData = encryptedRows
			await this.loadPageData()
		} catch (err) {
			this.error = err
			console.warn('[Katlux Providers] CFlatClientDataProvider setDataChunked error', err)
		} finally {
			this.loading = false
		}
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

	override clearEncryption(): void {
		super.clearEncryption()
		this._filterDirty = true
		this._sortDirty = true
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

	private _computeFilteredAndSorted(): void {
		// 1. Update filter if dirty
		if (this._filterDirty) {
			if (!this.filter || !this.filter.active) {
				this.filteredData = this.allData
			} else {
				const filterOpts = this._activeFilterEvaluator
					? { rowEvaluator: (row: any) => this._activeFilterEvaluator!(row) }
					: undefined
				const { results } = filterData(this.allData, this.filter, filterOpts)
				this.filteredData = results as TRow[]
			}
			this.rowCount = this.filteredData.length
			this._filterDirty = false
			if (this.sortList.length > 0) {
				this._sortDirty = true
			} else {
				this._rowMap = this.isEncryptionEnabled ? [...this.filteredData] : this.filteredData
				this._sortDirty = false
			}
		}

		// 2. Update sort & map array if dirty
		if (this._sortDirty) {
			if (this.sortList.length > 0) {
				this._rowMap = sortData(this.sortList, this.filteredData as unknown as TDataRow[]) as TRow[]
			} else {
				this._rowMap = this.isEncryptionEnabled ? [...this.filteredData] : this.filteredData
			}
			this._sortDirty = false
		}

		// 3. Serve a portion of the map array for the requested page
		if (this.pageSize <= 0) {
			this.pageData = this._rowMap
		} else if (!this.isEncryptionEnabled) {
			const startIndex = (this.currentPage - 1) * this.pageSize
			const endIndex = startIndex + this.pageSize
			this.pageData = this._rowMap.slice(startIndex, endIndex)
		}
	}

	async loadPageData(): Promise<void> {
		if (this._filterDirty) {
			if (this.searchIndex && this.filter && this.filter.active) {
				this._activeFilterEvaluator = await this.searchIndex.createFilterEvaluator(this.filter)
			} else {
				this._activeFilterEvaluator = null
			}
		} else if (!this.filter || !this.filter.active) {
			this._activeFilterEvaluator = null
		}

		if (!this.isEncryptionEnabled) {
			this.batchUpdates(() => {
				this.loading = true
				this.error = null
				try {
					this._computeFilteredAndSorted()
				} catch (err) {
					this.error = err
					console.warn('[Katlux Providers] CFlatClientDataProvider loadPageData error', err)
				} finally {
					this.loading = false
					this.initialLoad = false
				}
			})
			return
		}

		// Encrypted path: keep loading = true until decryption completes
		await this.batchUpdates(async () => {
			this.loading = true
			this.error = null
			try {
				this._computeFilteredAndSorted()
				if (this.pageSize <= 0) {
					if (this._rowMap && this._rowMap.length > 0) {
						const { rows, decrypted } = await this.decryptRows(this._rowMap)
						if (decrypted) {
							this._rowMap = rows
						}
					}
					this.pageData = this._rowMap
				} else {
					const startIndex = (this.currentPage - 1) * this.pageSize
					const endIndex = startIndex + this.pageSize
					const pageSlice = this._rowMap.slice(startIndex, endIndex)
					if (pageSlice && pageSlice.length > 0) {
						const { rows, decrypted } = await this.decryptRows(pageSlice)
						this.pageData = decrypted ? rows : pageSlice
					} else {
						this.pageData = []
					}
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

