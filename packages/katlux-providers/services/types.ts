export * from './EncryptionProvider/types'
import type { IProviderEncryptionOptions } from './EncryptionProvider/types'

// ============================================================================
// Standalone Provider & Subscriber Types (Zero Framework Dependencies)
// ============================================================================

export type TDataProviderListener<T = unknown> = (provider: T) => void
export type TUnsubscribe = () => void

// ============================================================================
// Filter Operator Enum (source of truth - toolkit imports this from providers)
// ============================================================================

export enum EDataFilterOperator {
	Equal = "==",
	NotEqual = "!=",
	GreaterThan = ">",
	LessThan = "<",
	GreaterThanOrEqual = ">=",
	LessThanOrEqual = "<=",
	In = "in",
	NotIn = "nin",
	And = "and",
	Or = "or",
	Nand = "nand",
	Nor = "nor"
}

// ============================================================================
// Cache-related Types
// ============================================================================

export enum ECacheStrategy {
	Application    = 'Application',
	ServerSession  = 'ServerSession',
	BrowserSession = 'BrowserSession',
	Memory         = 'Memory',
	LocalStorage   = 'LocalStorage',
	IndexedDB      = 'IndexedDB',
	Cookie         = 'Cookie'
}

export interface ICacheEntry<T> {
	data: T
	timestamp: number
	lifetime: number
	lastAccessed?: number
	accessCount?: number
}

export interface ICacheQuotaOptions {
	maxEntries?: number
	maxSizeBytes?: number
	quotaThresholdRatio?: number
	fallbackToMemory?: boolean
}

export interface ICookieCacheOptions {
	/** Default: 'lax'. */
	sameSite?: 'strict' | 'lax' | 'none'
	/**
	 * Adds the `Secure` flag. Default: auto-detected from the request protocol
	 * (https => true). Set explicitly to force it on or off.
	 */
	secure?: boolean
	/**
	 * Default: true. Only effective for cookies written on the server: browsers
	 * do not allow `document.cookie` to set HttpOnly, so client writes ignore it.
	 */
	httpOnly?: boolean
	/** Default: '/'. */
	path?: string
}

// ============================================================================
// Request Provider Types
// ============================================================================

export interface IRequestOptions {
	method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
	body?: any
	headers?: Record<string, string>
	cacheStrategy?: ECacheStrategy
	lifetime?: number // milliseconds
	key?: string // Unique key for caching, required if cacheStrategy is used
	cacheKey?: string // context/namespace key for shared cache storage
	query?: Record<string, unknown>
	deduplicate?: boolean
	context?: Record<string, unknown>
	disableCache?: boolean
	// Offline queue options
	queue?: boolean      // If true, enqueue this request instead of sending immediately
	queueLabel?: string  // Human-readable label for queue UI: "Saving Invoice #1024"
	label?: string
	tags?: string[]
	signal?: AbortSignal
	_generation?: number
	encryption?: IProviderEncryptionOptions
	/** If true, returns raw response without decrypting, useful for DataProvider lazy page-level decryption */
	skipDecryption?: boolean
	credentials?: RequestCredentials
}

// ============================================================================
// Request Queue Types
// ============================================================================

/** Queue persistence backend with automatic fallback: IndexedDB → LocalStorage → Memory */
export enum EQueueStorage {
	Memory       = 'Memory',
	LocalStorage = 'LocalStorage',
	IndexedDB    = 'IndexedDB'
}

/** Status of an item currently in the pending queue */
export type TQueueItemStatus = 'pending' | 'flushing'

/** A single mutation operation waiting to be sent */
export interface IQueuedOperation {
	id: string                     // Stable UUID — used for flushOne / discard / reorder
	url: string
	method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'
	options: IRequestOptions       // Full request options (body, headers, query, etc.)
	tags: string[]                 // Registry tags for post-flush refresh
	label?: string                 // Human-readable: "Saving Invoice #1024"
	createdAt: number              // Unix timestamp ms
	flushAttempts: number          // How many flush runs this item has survived (for UI display)
	status: TQueueItemStatus
}

/** An operation that failed permanently and was moved to the dead-letter store */
export interface IDeadLetterItem extends IQueuedOperation {
	failedAt: number               // Unix timestamp ms
	lastError: string              // Error message or HTTP status description
	httpStatus?: number            // HTTP status code if available (undefined for network errors)
}

/** Options for flush operations */
export interface IFlushOptions {
	tag?: string                   // Only flush items whose tags include this value
}

// ============================================================================
// Data Provider Types
// ============================================================================

export interface IKDatatableAction {
	action: Function
	label: string
	icon?: string
	iconOnly?: boolean
	type?: 'default' | 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'light' | 'dark'
	visible?: Function
}

// DataRow is a map for a data row
export type TDataRow = { [key: string]: any }

// DataFilter interface for filtering data
export interface IDataFilter {
	operator: EDataFilterOperator
	field: TDataRow | IDataFilter | IDataFilter[]
	active: boolean
}

// DataSort interface for sorting data
export interface IDataSort {
	field: string
	direction: 'asc' | 'desc'
}

// DataResult interface for the result
export interface IDataResult<TRow = TDataRow> {
	rowCount: number
	rows: TRow[]
}

// Function type for getting a page of data
export type TPageDataHandler<TRow = TDataRow> = (currentPage: number, pageSize: number, filter: IDataFilter, sortList: IDataSort[], options?: { disableCache?: boolean; signal?: AbortSignal }) => IDataResult<TRow> | Promise<IDataResult<TRow>>;

export interface IDataProviderOptions {
	apiUrl?: string
	idKey?: string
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
	urlPageParam?: string  // URL query param key for page sync (e.g., 'page', 'p')
	refreshOnMutation?: boolean
	filterDebounce?: number // Debounce time in ms for setFilter (defaults to 300)
	sortDebounce?: number   // Debounce time in ms for setSortList (defaults to 200)
	encryption?: IProviderEncryptionOptions
}

export interface IDataProviderState<TRow = TDataRow> {
	currentPage: number
	pageSize: number
	filter: IDataFilter | null
	sortList: IDataSort[]
	rowCount?: number
	loading?: boolean
	initialLoad?: boolean
	error?: Error | unknown
	pageData?: TRow[]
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

export * from './hydration/types'

// ============================================================================
// Tree Data Provider Types
// ============================================================================

export interface ITreeNode<TRow = TDataRow> {
	data: TRow
	id: string | number
	parentId: string | number | null
	depth: number
	hasChildren: boolean
	isExpanded: boolean
}

// Internal node without expansion state (static structure)
export interface ITreeNodeStatic<TRow = TDataRow> {
	data: TRow
	id: string | number
	parentId: string | number | null
	depth: number
	hasChildren: boolean
	childIds?: (string | number)[]
}

/**
 * A row enriched with tree metadata by a tree data provider
 */
export type TTreeRow<TRow = TDataRow> = TRow & {
	id?: string | number
	__treeNode?: ITreeNode<TRow>
	depth?: number
	hasChildren?: boolean
	isExpanded?: boolean
	parentId?: string | number | null
}

export type TreePaginationMode = 'all' | 'root'

/**
 * Interface describing a DataProvider with hierarchical tree capabilities
 */
export interface ITreeDataProvider<TRow = TDataRow> {
	toggleNode(id: string | number): void
	expandedNodes: Set<string | number> | { value: Set<string | number> }
	parentKey?: string
	expandedByDefault?: boolean
	paginateBy?: TreePaginationMode
	collapseAll?(): void
	expandAll?(): void
	isExpanded?(id: string | number): boolean
	allVisibleNodes?: ITreeNode<TRow>[]
	allVisibleRows?: (TRow & ITreeNode<TRow>)[]
}

export interface ITreeDataProviderOptions extends IDataProviderOptions {
	parentKey?: string
	idKey?: string
	expandedByDefault?: boolean
	paginateBy?: TreePaginationMode
}

/**
 * Tree-specific page data handler that includes tree parameters
 * Server handles tree building, visibility, and pagination
 */
export type TTreePageDataHandler<TRow = TDataRow> = (
	currentPage: number,
	pageSize: number,
	filter: IDataFilter,
	sortList: IDataSort[],
	treeParams: {
		expandedNodes: (string | number)[] | Set<string | number>,
		parentKey: string,
		idKey: string,
		paginateBy: TreePaginationMode,
		expandedByDefault: boolean
	},
	options?: { disableCache?: boolean; signal?: AbortSignal }
) => IDataResult<TRow> | Promise<IDataResult<TRow>>;

// ============================================================================
// Product Types
// ============================================================================

export interface KProductItemData {
	id: string | number
	title: string
	image?: string
	price?: number
	currency?: string
	description?: string
	[key: string]: unknown
}

export interface KProductRowAction {
	label: string
	icon?: string
	action: (item: KProductItemData) => void
	color?: 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'light' | 'dark' | 'default'
}
