import type { IDataFilter, IDataSort } from './filter'
import type { ECacheStrategy } from './cache'
import type { IProviderEncryptionOptions } from '../EncryptionProvider/types'

export type TDataProviderListener<T = unknown> = (provider: T) => void
export type TUnsubscribe = () => void

export interface IKDatatableAction {
	action(...args: unknown[]): unknown
	label: string
	icon?: string
	iconOnly?: boolean
	type?: 'default' | 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'light' | 'dark'
	visible?(...args: unknown[]): boolean
}

// DataRow is a map for a data row
export type TDataRow = Record<string, unknown>

// DataResult interface for the result
export interface IDataResult<TRow = TDataRow> {
	rowCount: number
	rows: TRow[]
}

// Function type for getting a page of data
export type TPageDataHandler<TRow = TDataRow> = (
	currentPage: number,
	pageSize: number,
	filter: IDataFilter | null,
	sortList: IDataSort[],
	options?: { disableCache?: boolean; signal?: AbortSignal; sideChannel?: boolean }
) => IDataResult<TRow> | Promise<IDataResult<TRow>>

export interface IBatchProgress {
	loaded: number
	total: number
	percent: number
}

export interface IBatchLoadedEvent<TRow = TDataRow> {
	pageNumber: number
	rows: TRow[]
	totalLoaded: number
	rowCount: number
}

export type TRowCountAccuracy = 'exact' | 'approximate'

export interface IRowCountMeta {
	/** Whether `rowCount` is an exact total or an upper-bound approximation. */
	accuracy: TRowCountAccuracy
	/** Lower bound: number of verified matching rows known so far. */
	verifiedCount: number
	/** Upper bound: maximum possible matching rows (`verifiedCount` when exact, `serverCandidateCount - discardedCount` when approximate). */
	upperBound: number
	/** Whether more unverified server candidate pages remain on the server. */
	hasMore: boolean
	/** Whether the most recent candidate-verification fetch stopped early upon hitting `maxCandidateRefillPages`. */
	refillCapped: boolean
	/** Number of sequential server page fetches performed during the most recent candidate-verification fill. */
	refillPagesFetched: number
}

export interface IDataProviderOptions {
	apiUrl?: string
	idKey?: string
	fields?: string[]
	filter?: IDataFilter
	sortList?: IDataSort[]
	pageSize?: number
	currentPage?: number
	SSR?: boolean
	initialLoad?: boolean
	cacheStrategy?: ECacheStrategy
	cacheLifetime?: number
	deduplicate?: boolean
	context?: Record<string, unknown>
	contextKey?: string
	refreshOnMutation?: boolean
	filterDebounce?: number // Debounce time in ms for setFilter (defaults to 300)
	sortDebounce?: number   // Debounce time in ms for setSortList (defaults to 200)
	encryption?: IProviderEncryptionOptions
	/**
	 * Maximum number of sequential server page fetches performed per page load or range fill
	 * during encrypted candidate verification (default: 3, hard cap: 20).
	 */
	maxCandidateRefillPages?: number
	batchSize?: number | false
	batchLoad?: 'initially' | 'onDemand'
	onDemandFilterPolicy?: 'ingestAll' | 'warnOnly'
	/** Maximum number of batches to retain in memory; oldest batches are evicted when exceeded. */
	maxCachedBatches?: number
	onBatchLoaded?(batch: IBatchLoadedEvent<unknown>): void
	/** Locale identifier (e.g. 'tr', 'tr-TR', 'de-DE') for locale-aware sorting and string normalization. */
	locale?: string
}

export interface IDataProviderState<TRow = TDataRow> {
	currentPage: number
	pageSize: number
	filter: IDataFilter | null
	sortList: IDataSort[]
	rowCount?: number
	isRowCountApproximate?: boolean
	rowCountMeta?: IRowCountMeta
	loading?: boolean
	initialLoad?: boolean
	error?: Error | unknown
	pageData?: TRow[]
	fields?: string[]
	isBatchLoading?: boolean
	batchProgress?: IBatchProgress
	loadedBatches?: number[]
	stateVersion?: number
	selectedRows?: TRow[]
	selectAll?: boolean
	unselectedRows?: TRow[]
	selectAllScope?: 'page' | 'all'
}

export interface IDataProviderSetStateOptions {
	immediate?: boolean
	silent?: boolean
}

export type TDataProviderStateChangeListener<TRow = TDataRow> = (
	state: IDataProviderState<TRow>,
	changedKeys: Array<keyof IDataProviderState<TRow>>
) => void

export interface IVirtualScrollState {
	startIndex: number
	endIndex: number
	scrollTop: number
	totalItems: number
	itemHeight: number
}
