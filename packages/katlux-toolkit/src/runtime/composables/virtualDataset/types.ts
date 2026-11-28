import type {
	ComputedRef,
	MaybeRefOrGetter,
	Ref,
	ShallowRef
} from 'vue'
import type { IDataFilter, IDataProviderState, IDataSort } from '@katlux/providers'
import type { IUseDataProviderReturn } from '../useDataProvider'

export interface IUseVirtualDatasetOptions<T = any> {
	/**
	 * Data provider instance, reactive ref to data provider, getter function,
	 * or an already initialized useDataProvider return object.
	 */
	dataProvider?: MaybeRefOrGetter<any> | IUseDataProviderReturn<T>

	/** Enable or disable virtualization. When false, acts as standard paginated dataset. */
	virtualScroll?: MaybeRefOrGetter<boolean | undefined>

	/** Height of each item in px (default: 40) or dynamic calculation callback */
	itemHeight?: MaybeRefOrGetter<number | ((item: T, index: number) => number) | undefined>

	/** Viewport height of the scroll container in px (default: 500) */
	viewportHeight?: MaybeRefOrGetter<number | undefined>

	/** Viewport height alias (same as viewportHeight) */
	containerHeight?: MaybeRefOrGetter<number | undefined>

	/** Number of buffer items above and below visible window (default: 5) */
	buffer?: MaybeRefOrGetter<number | undefined>

	/** Page size override (falls back to provider pageSize, then 10) */
	pageSize?: MaybeRefOrGetter<number | undefined>

	/** Primary key field name (default: provider.idKey || 'id') */
	idKey?: MaybeRefOrGetter<string | undefined>

	/** Columns count for grid layouts (default: 1) */
	columns?: MaybeRefOrGetter<number | undefined>

	/** Distance from bottom in px to trigger infinite/streaming load (default: 100) */
	scrollThreshold?: MaybeRefOrGetter<number | undefined>

	/** Callback fired when user scrolls near the bottom */
	onThresholdReach?: () => void

	/** Thead sticky offset in px for keyboard scroll calculation (default: 40) */
	theadStickyOffset?: number

	/** Two-way bound or reactive array of selected rows */
	selectedRows?: Ref<any[]>

	/** Two-way bound or reactive flag for select-all state */
	selectAll?: Ref<boolean>

	/** Two-way bound or reactive array of unselected rows (exclusion list for dataset scope) */
	unselectedRows?: Ref<any[]>

	/** Selection scope ('page' or 'dataset'). Note: virtual mode automatically enforces 'dataset' */
	selectAllScope?: MaybeRefOrGetter<'page' | 'dataset' | undefined>
}

export interface IUseVirtualDatasetReturn<T = any> {
	datasetItems: ComputedRef<T[]>
	datatableItems: ComputedRef<T[]>
	displayRows: ComputedRef<T[]>
	visibleItems: ComputedRef<T[]>
	startIndex: ComputedRef<number>
	endIndex: ComputedRef<number>
	topSpacerHeight: ComputedRef<number>
	bottomSpacerHeight: ComputedRef<number>
	totalHeight: ComputedRef<number>
	scrollTop: Ref<number>
	viewportHeight: Ref<number>
	containerRef: Ref<HTMLElement | null>
	onScroll: (e: Event | UIEvent) => void
	scrollToIndex: (index: number, behavior?: ScrollBehavior, offset?: number) => void
	containerCssVars: ComputedRef<Record<string, string>>

	deliveredRowsCache: ShallowRef<Map<any, T>>
	invalidateCache: () => void
	ensureVisiblePagesLoaded: () => void
	isCellEncrypted: (val: any) => boolean

	rowIdKey: ComputedRef<string>
	getRowKey: (row: any, index: number) => string | number
	selectedRows: Ref<any[]>
	selectAll: Ref<boolean>
	unselectedRows: Ref<any[]>
	effectiveSelectAllScope: ComputedRef<'page' | 'dataset'>
	selectedRowIds: ComputedRef<Set<any>>
	unselectedRowIds: ComputedRef<Set<any>>
	isRowSelected: (row: any) => boolean
	isRowIndeterminate: (row: any) => boolean
	pageSelectedCount: ComputedRef<number>
	isAllSelected: ComputedRef<boolean>
	isIndeterminate: ComputedRef<boolean>
	handleSelectAll: () => void
	toggleRow: (row: any) => void

	focusedIndex: Ref<number>
	handleKeyDown: (e: KeyboardEvent) => void
	ensureVisible: (index: number) => void

	rawProvider: any
	pageData: ShallowRef<T[]>
	pageRows: ComputedRef<T[]>
	rowCount: Ref<number>
	dpRowCount: Ref<number>
	filter: Ref<IDataFilter | null>
	dpFilter: Ref<IDataFilter | null>
	activeFilter: ComputedRef<IDataFilter | null>
	sortList: Ref<IDataSort[]>
	dpSortList: Ref<IDataSort[]>
	loading: Ref<boolean>
	dpLoading: Ref<boolean>
	initialLoad: Ref<boolean>
	dpInitialLoad: Ref<boolean>
	isLoading: ComputedRef<boolean>
	error: Ref<any>
	stateVersion: Ref<number>
	dpStateVersion: Ref<number>
	filterSortVersion: Ref<number>
	dpFilterSortVersion: Ref<number>
	currentPage: Ref<number>
	dpCurrentPage: Ref<number>
	pageSize: Ref<number>
	dpPageSize: Ref<number>
	effectivePageSize: ComputedRef<number>
	dpFields: ComputedRef<string[]>
	setCurrentPage: (page: number) => void
	setPageSize: (size: number) => void
	setFilter: (filter: IDataFilter | null, immediate?: boolean) => void | Promise<void>
	setSortList: (sortList: IDataSort[], immediate?: boolean) => void | Promise<void>
	refresh: () => Promise<void> | void
	loadPageData: () => Promise<void> | void
	getState: () => IDataProviderState<T>
	setState: (partial: Partial<IDataProviderState<T>>) => void
}

export interface ITreeSelectionGraph {
	isTree: boolean
	hasAllData: boolean
	parentKey: string
	idKey: string
	orderedRows: any[]
	rowIndexById: Map<any, number>
	nodeById: Map<any, any>
	parentById: Map<any, any | null>
	childrenByParent: Map<any, any[]>
}

export interface ITreeRowSelectionState {
	selected: boolean
	indeterminate: boolean
}

export interface ICreateTreeSelectionEvaluatorParams {
	graph: ITreeSelectionGraph
	dp: any
	selectAllActive: boolean
	selectedRowIds: Set<any>
	unselectedRowIds: Set<any>
	verifiedCompleteParents?: Set<any>
}

export interface IComputeNextTreeToggleParams {
	row: any
	graph: ITreeSelectionGraph
	dp: any
	idKey: string
	selectAllActive: boolean
	currentSelectedRows: any[]
	currentUnselectedRows: any[]
	selectedRowIds: Set<any>
	unselectedRowIds: Set<any>
	isCurrentlySelected: boolean
	pendingSelectedParents: Set<any>
	pendingUnselectedParents: Set<any>
	verifiedCompleteParents?: Set<any>
}

export interface IComputeNextTreeToggleResult {
	selectedRows?: any[]
	unselectedRows?: any[]
}

