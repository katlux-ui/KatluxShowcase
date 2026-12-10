import type { Ref } from 'vue'
import type { IDataFilter, IDataSort } from '@katlux/providers'

export type TChartRecord = Record<string, unknown>

export interface IChartPagePayload<T = TChartRecord> {
	readonly rows?: readonly T[]
}

export interface IChartDataProvider<T = TChartRecord> {
	readonly filter?: IDataFilter | TChartRecord | null | Ref<IDataFilter | TChartRecord | null>
	readonly hasFilter?: boolean | (() => boolean)
	readonly sortList?: readonly IDataSort[] | Ref<readonly IDataSort[]>
	readonly filteredData?: readonly T[] | Ref<readonly T[]>
	readonly unpaginatedData?: readonly T[] | null | Ref<readonly T[] | null>
	readonly allData?: readonly T[] | Ref<readonly T[]>
	readonly pageData?: readonly T[] | IChartPagePayload<T> | Ref<readonly T[] | IChartPagePayload<T>>
	readonly loading?: boolean | Ref<boolean>
	readonly initialLoad?: boolean | Ref<boolean>
	readonly error?: unknown
	readonly hasPendingDebounce?: boolean
	readonly fetchAll?: (options?: { disableCache?: boolean; signal?: AbortSignal }) => Promise<unknown>
	readonly subscribe?: (listener: () => void) => () => void
	readonly refresh?: () => Promise<void> | void
	readonly loadPageData?: () => Promise<void> | void
}

export interface IChartProviderInternal<T = TChartRecord> extends IChartDataProvider<T> {
	readonly _filterDirty?: boolean
	readonly _sortDirty?: boolean
	readonly _rowMap?: readonly T[] | Ref<readonly T[]>
	readonly _allData?: readonly T[] | Ref<readonly T[]>
}

export type TChartDataProviderInput<T = TChartRecord> = IChartDataProvider<T> | null | undefined

export interface IChartHoveredSeriesPoint<T = TChartRecord> {
	x: number
	y: number
	color: string
	item: T
	index: number
}
