import type { Component, ComponentPublicInstance, ComputedRef, MaybeRefOrGetter, Ref, ShallowRef, Slot, WritableComputedRef } from 'vue'
import type {
	ADataProvider,
	CFlatClientDataProvider,
	IDataFilter,
	IDataProviderState,
	IDataSort,
	IKDatatableAction,
	IRowCountMeta,
	ITreeDataProvider,
	TDataRow
} from '@katlux/providers'

// ============================================================================
// Nuxt Module Options
// ============================================================================

export interface ModuleOptions {
	autoAiReference?: boolean
	[key: string]: unknown
}

// ============================================================================
// Shared DOM, Preset & Template Utility Types
// ============================================================================

export interface MeasurableAndFocusableElement extends Element {
	focus?: (options?: FocusOptions) => void
	tabIndex?: number
}

export type DomTargetLike =
	| Element
	| Node
	| import('vue').ComponentPublicInstance
	| { $el?: unknown; focus?: () => void; getBoundingClientRect?: () => DOMRect }
	| null
	| undefined

export type PresetComponentEntry = Component | (() => Promise<{ default?: Component } | Component | unknown>)

export interface IComponentFnMeta {
	setup?: unknown
	render?: unknown
	__name?: unknown
	__file?: unknown
}

export type TAsyncComponentModuleLoader = () => Promise<Component | { default: Component }>

export interface IElementWithVsObserver extends Element {
	__vsObserver?: ResizeObserver
}

export interface IKatluxNuxtAppCompat {
	runWithContext: <T>(fn: () => T) => T
	provide: (name: string, value: unknown) => void
	payload: { data: Record<string, unknown> }
	ssrContext?: { event?: unknown }
	vueApp: {
		directive: (name: string, directive: unknown) => unknown
		_context: import('vue').AppContext
		[key: string]: unknown
	}
	$t?: (key: string, params?: Record<string, unknown>) => string
	$i18n?: {
		locale?: string | { value?: string }
		t?: (key: string, params?: Record<string, unknown>) => string
	}
	i18n?: {
		locale?: { value?: string }
	}
	[key: string]: unknown
}

export interface IKatluxPresetOption {
	name: string
	value: string | string[]
}

export interface IKatluxToolkitConfig {
	activePreset?: string | string[]
	presetList?: IKatluxPresetOption[]
	presetsDir?: string
	locale?: string
	translations?: Record<string, string | Record<string, string>>
	[key: string]: unknown
}

export interface IKatluxAppConfigCompat {
	katluxToolkit?: IKatluxToolkitConfig
	katluxProviders?: {
		locale?: string
		[key: string]: unknown
	}
	[key: string]: unknown
}

export interface IKatluxRuntimeBridge {
	useAppConfig?: () => IKatluxAppConfigCompat
	useState?: <T = unknown>(key?: string, init?: () => T) => Ref<T>
	useNuxtApp?: () => IKatluxNuxtAppCompat
	useRuntimeConfig?: () => IKatluxRuntimeConfig
	useCookie?: <T = unknown>(name: string, opts?: Record<string, unknown>) => Ref<T | null | undefined>
	useHead?: (input: Record<string, unknown> | (() => Record<string, unknown>)) => void
}

export interface IKatluxRuntimeContext {
	config: IKatluxAppConfigCompat
	activePreset: Ref<string | string[]>
	presetList: Ref<IKatluxPresetOption[]>
	setPreset: (preset: string | string[]) => void
	i18n?: {
		t?: (key: string, params?: TKatluxI18nParams) => string
		locale?: string | Ref<string> | { value?: string }
	} | null
	presetsDir?: string
	linkComponent?: Component | string | null
	event?: unknown
}

export interface IKatluxContextGlobals {
	useRequestEvent?: () => unknown
	useNuxtApp?: () => IKatluxNuxtAppCompat
	useAppConfig?: () => IKatluxAppConfigCompat
	useState?: <T = unknown>(key?: string, init?: () => T) => Ref<T>
	useRuntimeConfig?: () => IKatluxRuntimeConfig
	useCookie?: <T = unknown>(name: string, opts?: Record<string, unknown>) => Ref<T | null | undefined>
	useHead?: (input: Record<string, unknown> | (() => Record<string, unknown>)) => void
	__katlux_event?: unknown
	__h3_event?: unknown
	__katlux_get_event?: () => unknown
}

export interface KBaseLinkProps {
	to?: string | Record<string, unknown>
	href?: string
	target?: string
	rel?: string
	external?: boolean
}

export interface IResolveLinkOptions {
	to?: string | Record<string, unknown>
	href?: string
	external?: boolean
	override?: Component | string | null
}

export interface IVNodeLike {
	el?: Node | null
	anchor?: Node | null
	component?: { subTree?: IVNodeLike | null } | null
	children?: unknown
}

export interface IComponentInstanceLike {
	$el?: Node | null
	$?: { subTree?: IVNodeLike | null } | null
}

export type TExtraInsideTarget =
	| string
	| Node
	| HTMLElement
	| Ref<unknown>
	| ComponentPublicInstance
	| { $el?: unknown }
	| ((target: HTMLElement) => boolean)

export type TUnwrappedExtraInsideTarget = Exclude<TExtraInsideTarget, Ref<unknown>>

export interface IClickOutsideOptions {
	handler: (event: Event) => void
	extraInside?: TExtraInsideTarget | TExtraInsideTarget[]
}

export interface INuxtHydrationAppLike {
	runWithContext?: <T>(fn: () => T) => T
	payload?: {
		data?: Record<string, unknown>
	}
	ssrContext?: {
		payload?: {
			data?: Record<string, unknown>
		}
	}
}

export interface IKatluxToolkitPresetConfig {
	activePreset?: string | string[]
}

export interface IKatluxRuntimeConfig {
	public?: {
		katluxToolkit?: {
			presetsDir?: string
		}
	}
}

export interface INuxtAppWithPresetResolver<T = unknown> {
	$presetResolver?: T
}

export interface INuxtAppWithTemplateResolver<T = unknown> {
	$templateResolver?: T
}

export type TUseRequestHeaders = (include?: string[]) => Record<string, string | undefined>

export interface IKatluxCompatGlobals {
	useNuxtApp?: (...args: never[]) => unknown
	useAsyncData?: (...args: never[]) => unknown
	useNuxtData?: (...args: never[]) => unknown
	clearNuxtData?: (...args: never[]) => unknown
	useRoute?: (...args: never[]) => unknown
	useRouter?: (...args: never[]) => unknown
	onNuxtReady?: (...args: never[]) => unknown
	useRequestEvent?: (...args: never[]) => unknown
	useRequestHeaders?: TUseRequestHeaders
}

export interface IKatluxEventGlobal<TEvent = unknown> {
	__katlux_get_event?: () => TEvent | undefined
}

export type TKatluxI18nParams = Record<string, unknown>

export interface IKatluxI18nNuxtAppLike {
	$t?: (key: string, params?: TKatluxI18nParams) => string
	$i18n?: {
		locale?: string | { value?: string }
		t?: (key: string, params?: TKatluxI18nParams) => string
	}
	i18n?: {
		locale?: { value?: string }
	}
}

export interface IKatluxI18nAppConfigLike {
	katluxToolkit?: {
		locale?: string
		translations?: Record<string, string | Record<string, string>>
	}
}

export interface IKatluxI18nGlobals {
	useNuxtApp?: () => IKatluxI18nNuxtAppLike
	useAppConfig?: () => IKatluxI18nAppConfigLike
}

export interface PresetMetadata {
	componentName: string
	presetName: string | string[]
	hasCustomPreset: boolean
	hasCustomStyles: boolean
	presetPath?: string
	stylesPath?: string
}

export interface PresetCache {
	[key: string]: PresetMetadata
}

export interface TemplateMetadata {
	componentName: string
	templateName: string | string[]
	hasCustomTemplate: boolean
	hasCustomStyles: boolean
	templatePath?: string
	stylesPath?: string
}

export interface UseTemplateOptions {
	componentName: string
	fallbackToDefault?: boolean
}

export interface UseTemplateReturn {
	metadata: Ref<TemplateMetadata>
	isCustomTemplate: Ref<boolean>
	templateName: Ref<string | string[]>
	isLoading: Ref<boolean>
	error: Ref<Error | null>
	refreshTemplate: () => void
}

// ============================================================================
// DataProvider, Virtual Scroll & Virtual Dataset Composables
// ============================================================================

export type TDataProviderRefLike<T = TDataRow> = ADataProvider<T> | IDataProviderLike

export interface IDataProviderLike {
	idKey?: string
	parentKey?: string
	pageData?: readonly unknown[] | Ref<readonly unknown[]> | { value?: readonly unknown[] }
	rowCount?: number | Ref<number> | { value?: number }
	isRowCountApproximate?: boolean | Ref<boolean> | { value?: boolean }
	rowCountMeta?: IRowCountMeta | null | Ref<IRowCountMeta | null> | { value?: IRowCountMeta | null }
	currentPage?: number | Ref<number> | { value?: number }
	pageSize?: number | Ref<number> | { value?: number }
	loading?: boolean | Ref<boolean> | { value?: boolean }
	initialLoad?: boolean | Ref<boolean> | { value?: boolean }
	error?: unknown
	filter?: IDataFilter | null | Ref<IDataFilter | null> | { value?: IDataFilter | null }
	sortList?: readonly IDataSort[] | Ref<readonly IDataSort[]> | { value?: readonly IDataSort[] }
	fields?: readonly string[]
	stateVersion?: number | Ref<number> | { value?: number }
	allData?: readonly unknown[] | Ref<readonly unknown[]> | { value?: readonly unknown[] }
	rowMap?: readonly unknown[] | Ref<readonly unknown[]> | { value?: readonly unknown[] }
	allVisibleRows?: readonly unknown[] | Ref<readonly unknown[]> | { value?: readonly unknown[] }
	allVisibleNodes?: readonly unknown[] | Ref<readonly unknown[]> | { value?: readonly unknown[] }
	visibleRows?: readonly unknown[] | Ref<readonly unknown[]> | { value?: readonly unknown[] }
	filteredData?: readonly unknown[] | Ref<readonly unknown[]> | { value?: readonly unknown[] }
	data?: readonly unknown[]
	unpaginatedData?: readonly unknown[] | null
	paginateBy?: string
	nextPage?(): void
	selectedRows?: readonly unknown[] | Ref<readonly unknown[]> | { value?: readonly unknown[] }
	selectAll?: boolean | Ref<boolean> | { value?: boolean }
	unselectedRows?: readonly unknown[] | Ref<readonly unknown[]> | { value?: readonly unknown[] }
	expandedNodes?: Set<string | number> | readonly (string | number)[] | Ref<Set<string | number> | readonly (string | number)[]> | { value?: Set<string | number> | readonly (string | number)[] }
	batchLoad?: string
	loadedBatches?: Set<number>
	batchProgress?: unknown
	isBatchLoading?: boolean
	isEncryptionEnabled?: boolean
	encryption?: {
		enabled?: boolean
		decryptedCache?: boolean
		maxDecryptedCacheSize?: number
	}
	cipherProvider?: {
		isEncrypted?(val: unknown): boolean
	}
	getDecryptedRow?(row: unknown): unknown
	resolveRangeRows?(start: number, end: number, options?: { signal?: AbortSignal }): Promise<unknown[]> | unknown[]
	getWindowRows?(start: number, end: number, options?: { signal?: AbortSignal }): Promise<unknown[]> | unknown[]
	loadRange?(start: number, end: number, options?: { signal?: AbortSignal }): Promise<void> | void
	ensureRangeLoaded?(start: number, end: number): void
	fetchAll?(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<unknown[]> | unknown[]
	toggleNode?(nodeId: string | number): void | Promise<void>
	subscribe?: ((listener: () => void) => () => void) | ((listener: () => void) => void)
	cancelPending?(): void
	setCurrentPage?(page: number): void | Promise<void>
	setPageSize?(size: number, resetPage?: boolean): void | Promise<void>
	setFilter?(filter: IDataFilter | null, immediate?: boolean): void | Promise<void>
	setSortList?(sortList: IDataSort[], immediate?: boolean): void | Promise<void>
	refresh?(hardRefresh?: boolean): Promise<void> | void
	loadPageData?(options?: { disableCache?: boolean; signal?: AbortSignal }): Promise<void> | void
	getState?(): IDataProviderState<unknown>
	setState?(partial: Partial<IDataProviderState<unknown>>): void
	on?: ((event: string, listener: (...args: unknown[]) => void) => () => void) | ((event: string, listener: (...args: unknown[]) => void) => void)
	off?(event: string, listener?: (...args: unknown[]) => void): void
}

export interface ITreeProviderCompat extends IDataProviderLike {
	setExpandedNodes?(nodes: Set<string | number>): void
	clearVisibleCache?(): void
	updatePageData?(): void
	notify?(): void
}

export interface IUseDataProviderOptions<_TRow = TDataRow> {
	currentPage?: Ref<number> | WritableComputedRef<number>
	pageSize?: Ref<number> | WritableComputedRef<number>
	filter?: Ref<IDataFilter | null> | WritableComputedRef<IDataFilter | null>
	sortList?: Ref<IDataSort[]> | WritableComputedRef<IDataSort[]>
}

export interface IUseDataProviderReturn<T = TDataRow> {
	rawProvider: IDataProviderLike
	pageData: Ref<T[]>
	rowCount: Ref<number>
	isRowCountApproximate: Ref<boolean>
	rowCountMeta: Ref<IRowCountMeta | null>
	currentPage: Ref<number>
	pageSize: Ref<number>
	loading: Ref<boolean>
	initialLoad: Ref<boolean>
	error: Ref<unknown>
	filter: Ref<IDataFilter | null>
	sortList: Ref<IDataSort[]>
	fields: Ref<string[]>
	stateVersion: Ref<number>
	filterSortVersion: Ref<number>
	setCurrentPage: (page: number) => void
	setPageSize: (size: number) => void
	setFilter: (filter: IDataFilter | null, immediate?: boolean) => void | Promise<void>
	setSortList: (sortList: IDataSort[], immediate?: boolean) => void | Promise<void>
	refresh: (hardRefresh?: boolean) => Promise<void>
	loadPageData: (options?: { disableCache?: boolean }) => Promise<void> | void
	getState: () => IDataProviderState<T>
	setState: (partial: Partial<IDataProviderState<T>>) => void
}

export interface IUseVirtualScrollOptions<T> {
	/** Reactive array, computed ref, or getter function for items (optional if totalCount is provided) */
	items?: MaybeRefOrGetter<T[]>
	/** Total count of items for virtualization (takes precedence over items.length if provided) */
	totalCount?: MaybeRefOrGetter<number | undefined>
	/** Optional on-demand item resolver callback for index */
	getItem?: (index: number) => T
	/** Height of each item in px (default: 40) or dynamic calculation function */
	itemHeight?: MaybeRefOrGetter<number | ((item: T, index: number) => number) | undefined>
	/** Viewport height of the scroll container in px (default: 400) */
	containerHeight?: MaybeRefOrGetter<number | undefined>
	/** Number of buffer items above and below the visible window (default: 5) */
	buffer?: MaybeRefOrGetter<number | undefined>
	/** Parametric opt-in flag. When false, returns all items with 0 spacers (default: false) */
	virtualScroll?: MaybeRefOrGetter<boolean | undefined>
	/** Number of columns for grid virtualization (default: 1) */
	columns?: MaybeRefOrGetter<number | undefined>
	/** Distance from bottom in px to trigger infinite/streaming load (default: 100) */
	scrollThreshold?: MaybeRefOrGetter<number | undefined>
	/** Callback fired when user scrolls near the bottom */
	onThresholdReach?: () => void
}

export interface IUseVirtualScrollReturn<T> {
	startIndex: ComputedRef<number>
	endIndex: ComputedRef<number>
	visibleItems: ComputedRef<T[]>
	topSpacerHeight: ComputedRef<number>
	bottomSpacerHeight: ComputedRef<number>
	totalHeight: ComputedRef<number>
	scrollTop: Ref<number>
	viewportHeight: Ref<number>
	containerRef: Ref<HTMLElement | null>
	onScroll: (e: Event | UIEvent) => void
	scrollToIndex: (index: number, behavior?: ScrollBehavior, offset?: number) => void
	containerCssVars: ComputedRef<Record<string, string>>
}

export interface IVirtualEncryptionCachePolicy {
	/** True when the bound provider has encryption enabled. */
	isEncrypted: boolean
	/** True when encrypted and `encryption.decryptedCache !== true` (zero-trust default). */
	evictOffscreen: boolean
	/** Bounded LRU capacity aligned with `encryption.maxDecryptedCacheSize` when `decryptedCache === true`; `null` otherwise. */
	maxCacheSize: number | null
}

export interface IVirtualProviderSnapshot {
	provider: unknown
	stateVersion: number
	pageRowsRef: unknown[]
	allDataRef: unknown
	loading: boolean
	initialLoad: boolean
	error: unknown
	rowCount: number
	currentPage: number
	batchGeneration: unknown
	loadedBatchesSize: number
	batchProgress: unknown
	isBatchLoading: boolean
	customChangeCount: number
}

export interface IUseVirtualDatasetOptions<T = TDataRow> {
	/**
	 * Data provider instance, reactive ref to data provider, getter function,
	 * or an already initialized useDataProvider return object.
	 */
	dataProvider?: MaybeRefOrGetter<IDataProviderLike | null | undefined> | IUseDataProviderReturn<T>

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
	selectedRows?: Ref<NoInfer<T>[]>

	/** Two-way bound or reactive flag for select-all state */
	selectAll?: Ref<boolean>

	/** Two-way bound or reactive array of unselected rows (exclusion list for dataset scope) */
	unselectedRows?: Ref<NoInfer<T>[]>

	/** Selection scope ('page' or 'dataset'). Note: virtual mode automatically enforces 'dataset' */
	selectAllScope?: MaybeRefOrGetter<'page' | 'dataset' | undefined>

	/** Optional callback invoked when lazy tree selection propagation updates selection arrays */
	onTreeSelectionSync?: (changes: { selectedRows?: NoInfer<T>[]; unselectedRows?: NoInfer<T>[] }) => void
}

export interface IUseVirtualDatasetReturn<T = TDataRow> {
	datasetItems: ComputedRef<T[]>
	inMemoryDatasetRows: ComputedRef<T[] | undefined>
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

	deliveredRowsCache: ShallowRef<Map<unknown, T>>
	invalidateCache: () => void
	ensureVisiblePagesLoaded: () => void
	isCellEncrypted: (val: unknown) => boolean

	rowIdKey: ComputedRef<string>
	getRowKey: (row: T | object | string | number | null | undefined, index: number) => string | number
	selectedRows: Ref<T[]>
	selectAll: Ref<boolean>
	unselectedRows: Ref<T[]>
	effectiveSelectAllScope: ComputedRef<'page' | 'dataset'>
	selectedRowIds: ComputedRef<Set<unknown>>
	unselectedRowIds: ComputedRef<Set<unknown>>
	isRowSelected: (row: T | object | string | number) => boolean
	isRowIndeterminate: (row: T | object | string | number) => boolean
	pageSelectedCount: ComputedRef<number>
	isAllSelected: ComputedRef<boolean>
	isIndeterminate: ComputedRef<boolean>
	handleSelectAll: () => void
	toggleRow: (row: T | object | string | number) => void

	focusedIndex: Ref<number>
	handleKeyDown: (e: KeyboardEvent) => void
	ensureVisible: (index: number) => void

	rawProvider: IDataProviderLike
	pageData: ShallowRef<T[]>
	pageRows: ComputedRef<T[]>
	rowCount: Ref<number>
	dpRowCount: Ref<number>
	isRowCountApproximate: Ref<boolean>
	rowCountMeta: Ref<IRowCountMeta | null>
	dpRowCountMeta: Ref<IRowCountMeta | null>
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
	error: Ref<unknown>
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
	retry: () => Promise<void>
	virtualTotalCount: ComputedRef<number>
	getState: () => IDataProviderState<T>
	setState: (partial: Partial<IDataProviderState<T>>) => void
}

export interface ITreeSelectionGraph<T = TDataRow> {
	isTree: boolean
	hasAllData: boolean
	parentKey: string
	idKey: string
	orderedRows: T[]
	rowIndexById: Map<unknown, number>
	nodeById: Map<unknown, T>
	parentById: Map<unknown, unknown | null>
	childrenByParent: Map<unknown, T[]>
}

export interface ITreeRowSelectionState {
	selected: boolean
	indeterminate: boolean
}

export interface ICreateTreeSelectionEvaluatorParams<T = TDataRow> {
	graph: ITreeSelectionGraph<T>
	dp: IDataProviderLike | null | undefined
	selectAllActive: boolean
	selectedRowIds: Set<unknown>
	unselectedRowIds: Set<unknown>
	verifiedCompleteParents?: Set<unknown>
}

export interface IComputeNextTreeToggleParams<T = TDataRow> {
	row: T
	graph: ITreeSelectionGraph<T>
	dp: IDataProviderLike | null | undefined
	idKey: string
	selectAllActive: boolean
	currentSelectedRows: T[]
	currentUnselectedRows: T[]
	selectedRowIds: Set<unknown>
	unselectedRowIds: Set<unknown>
	isCurrentlySelected: boolean
	pendingSelectedParents: Set<unknown>
	pendingUnselectedParents: Set<unknown>
	verifiedCompleteParents: Set<unknown>
}

export interface IComputeNextTreeToggleResult<T = TDataRow> {
	selectedRows?: T[]
	unselectedRows?: T[]
}

export interface IDataProviderInternalFields {
	_rowMap?: readonly unknown[]
	_batchGeneration?: unknown
	_isSparse?: boolean
	_expectedRowCount?: number
}

export interface IVirtualTreeNodeMeta {
	id?: unknown
	parentId?: unknown
	childIds?: unknown[]
	childCount?: number
	hasChildren?: boolean
	isExpanded?: boolean
	depth?: number
}

export interface IVirtualTreeRow extends Record<string, unknown> {
	id?: unknown
	_id?: unknown
	__skeleton?: boolean
	__error?: boolean
	__treeNode?: IVirtualTreeNodeMeta
	childCount?: number
	hasChildren?: boolean
	depth?: number
}

// ============================================================================
// Form Validation & Toast Composables
// ============================================================================

export interface StandardSchemaV1<Input = unknown, Output = Input> {
	readonly '~standard': {
		readonly version: 1
		readonly vendor: string
		readonly validate: (value: unknown) => StandardSchemaV1.Result<Output> | Promise<StandardSchemaV1.Result<Output>>
		readonly types?: {
			readonly input: Input
			readonly output: Output
		}
	}
}

// Standard Schema v1 spec requires interface + namespace declaration merging.
// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace StandardSchemaV1 {
	export type Result<Output> = SuccessResult<Output> | FailureResult
	export interface SuccessResult<Output> {
		readonly value: Output
		readonly issues?: undefined
	}
	export interface FailureResult {
		readonly issues: ReadonlyArray<Issue>
	}
	export interface Issue {
		readonly message: string
		readonly path?: ReadonlyArray<PropertyKey | PathSegment>
	}
	export interface PathSegment {
		readonly key: PropertyKey
	}
}

export interface ZodLikeSchema<TOutput = unknown> {
	safeParse?: (data: unknown) => { success: true; data: TOutput } | { success: false; error: { issues: Array<{ path: Array<string | number>; message: string }> } }
	safeParseAsync?: (data: unknown) => Promise<{ success: true; data: TOutput } | { success: false; error: { issues: Array<{ path: Array<string | number>; message: string }> } }>
}

export type CustomValidator<T = unknown> = (values: T) => Record<string, string> | Promise<Record<string, string>>

export type KatluxFormSchema<T = unknown> = StandardSchemaV1<unknown, T> | ZodLikeSchema<T> | CustomValidator<T>

export type ValidationMode = 'onBlur' | 'onChange' | 'onSubmit'

export interface UseKatluxFormOptions<TValues extends Record<string, unknown> = Record<string, unknown>, TOutput = TValues> {
	initialValues?: TValues
	schema?: KatluxFormSchema<TOutput> | KatluxFormSchema<TValues> | KatluxFormSchema<Record<string, unknown>> | KatluxFormSchema<unknown>
	mode?: ValidationMode
	reValidateMode?: ValidationMode
	focusOnError?: boolean
}

export interface RegisterOptions {
	transform?: (value: unknown) => unknown
	validation?: 'error' | 'warning' | 'success' | null
	validationText?: string
}

export interface FieldBinding<T = unknown> {
	name: string
	modelValue: T
	'onUpdate:modelValue': (value: T) => void
	validation: 'error' | 'warning' | 'success' | null
	validationText: string
	onBlur: () => void
	'aria-invalid'?: boolean
	'aria-describedby'?: string
}

export type KToastType = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'error' | 'default'

export type KToastPosition =
	| 'top-right'
	| 'top-left'
	| 'top-center'
	| 'bottom-right'
	| 'bottom-left'
	| 'bottom-center'

export interface KToastProps {
	modelValue: boolean
	text?: string
	title?: string
	timeout?: number
	teleport?: boolean
	type?: KToastType
	pauseOnHover?: boolean
}

export interface KToastEmits {
	(e: 'update:modelValue', value: boolean): void
	(e: 'close'): void
}

export interface KToastOptions {
	id?: string | number
	text?: string
	title?: string
	type?: KToastType
	duration?: number
	timeout?: number
	position?: KToastPosition
	pauseOnHover?: boolean
	closeable?: boolean
	onClose?: () => void
}

export interface KToastItem {
	id: string | number
	text: string
	title?: string
	type: KToastType
	duration: number
	position: KToastPosition
	pauseOnHover: boolean
	closeable: boolean
	createdAt: number
	remaining: number
	startedAt: number
	timerId: ReturnType<typeof setTimeout> | null
	paused: boolean
	onClose?: () => void
}

// ============================================================================
// Component Props & Emits Contracts
// ============================================================================

export interface KAccordionProps {
	multiOpen?: boolean
	modelValue?: string | string[] | number | number[]
}

export interface KAccordionEmits {
	(e: 'update:modelValue' | 'change', value: string | string[] | number | number[]): void
}

export interface KAccordionItemProps {
	title: string
	isOpen?: boolean
}

export type KAlertType = 'info' | 'success' | 'warning' | 'danger'

export interface KAlertProps {
	modelValue?: boolean
	type?: KAlertType
	title?: string
	dismissible?: boolean
	icon?: string
	hideIcon?: boolean
}

export interface KAlertEmits {
	(e: 'update:modelValue', value: boolean): void
	(e: 'dismiss'): void
}

export interface KBulkActionsProps {
	bulkActions?: IKDatatableAction[]
	selectedRows?: TDataRow[]
	selectAll?: boolean
	unselectedRows?: TDataRow[]
	totalCount?: number
	filter?: IDataFilter | null
	idKey?: string
	datasetRows?: TDataRow[]
	dataProvider?: CFlatClientDataProvider
}

export type TBulkActionsPayload<TRow = TDataRow> = TRow[] & {
	isAllSelected: boolean
	selectedRows: TRow[]
	selectedRowKeys: Array<string | number>
	unselectedRows: TRow[]
	unselectedRowKeys: Array<string | number>
	filter?: IDataFilter | null
}

export interface KButtonProps {
	type?: 'default' | 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'light' | 'dark'
	size?: 'large' | 'medium' | 'small'
	disabled?: boolean
	loading?: boolean
	iconOnly?: boolean
	href?: string
}

export interface KButtonEmits {
	(e: 'click'): void
}

export type TMarkedDayType = 'default' | 'success' | 'error' | 'warning' | 'primary' | 'secondary' | 'dark'

export type TDAY_NAME = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat'

export type TDayOfYear = {
	month: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12
	day: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31
}

export interface IDayStyle {
	isOffday?: boolean
	isBold?: boolean
	isUnderlined?: boolean
	isDisabled?: boolean
	isCircled?: boolean
}

export interface IDefinedDay {
	date: Date | string | IRecurringDate
	dayStyle?: IDayStyle
}

export interface IMarkedDay extends IDefinedDay {
	type?: TMarkedDayType
	label?: string
	description?: string
}

export interface IRecurringDate {
	startDate?: Date | string
	endDate?: Date | string
	occurrenceCountLimit?: number
	recurringRules: IRecurringRule[]
}

export interface IRecurringRule {
	unit: 'week' | 'month' | 'year'
	unitOccuranceStartIndex?: number
	unitOccurrenceLimit?: number
	reverse?: boolean
	daysOfWeek?: TDAY_NAME[]
	daysOfMonth?: number[]
	daysOfYear?: TDayOfYear[]
}

export type TDayWithRecurring = IMarkedDay | IDefinedDay

export interface KCalendarProps {
	view?: string
	viewCount?: number
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	day?: Date | string
	selectedDay?: Date | string | (Date | string | null)[]
	modelValue?: Date | string | (Date | string | null)[]
	range?: boolean
	min?: Date | string | null
	max?: Date | string | null
}

export interface KCalendarEmits {
	(e: 'update:selectedDay' | 'update:modelValue', value: Date | string | [Date, Date] | (Date | string | null)[]): void
	(e: 'dayClicked', date: Date, marked: IMarkedDay[]): void
}

export interface KCalendarMonthProps {
	month: number
	year: number
	showingDate?: Date
	startingWeekday?: string
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	selectedDay?: Date | string | (Date | string | null)[]
	range?: boolean
	hoverDate?: Date | null
	min?: Date | string | null
	max?: Date | string | null
}

export interface KCalendarMonthEmits {
	(e: 'update:selectedDay', value: Date | string | (Date | string | null)[]): void
	(e: 'dayClicked', value: Date | string): void
	(e: 'dayHover', value: Date | null): void
}

export interface KCalendarWeekProps {
	currentDate?: Date | string
	selectedDay?: Date | string
	markedDays?: IMarkedDay[]
	dayClicked?: (date: Date) => void
}

export interface KCheckboxProps {
	disabled?: boolean
	value?: unknown
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	label?: string
	idKey?: string
	indeterminate?: boolean
}

export type ComboboxItem = TDataRow
export type TSelectionModelValue = string | number | object | Array<string | number | object> | null

export interface KComboboxProps {
	label?: string
	dataProvider: ADataProvider
	closeOnSelect?: boolean
	disabled?: boolean
	multiSelect?: boolean
	maxSelectedDisplay?: number | string | false
	placeholder?: string
	searchbox?: boolean
	searchPlaceholder?: string
	searchtext?: string
	visibleFields?: Array<string> | null
	labelField: string
	valueField?: string
	modelValue?: TSelectionModelValue
	teleportTo?: string
	isOptionsOpen?: boolean
	fullWidth?: boolean
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	virtualScroll?: boolean
	itemHeight?: number
	buffer?: number
	maxHeight?: number
	scrollState?: { loadedCount: number; hasMore: boolean; lastAppendedPage: number; totalCount: number }
}

export interface KComboboxEmits {
	(e: 'update:modelValue', value: unknown): void
	(e: 'update:isOptionsOpen', value: boolean): void
	(e: 'update:searchtext', value: string): void
	(e: 'update:scrollState', state: { loadedCount: number; hasMore: boolean; lastAppendedPage: number; totalCount: number }): void
	(e: 'blur', event: FocusEvent): void
}

export type CompositeInputType = 'textbox' | 'textarea' | 'maskedtextbox' | 'combobox' | 'datepicker' | 'datetimepicker' | 'hourpicker'
export type SelectionSide = 'left' | 'right'

export interface ICompositeItem {
	selection: unknown
	value: unknown
}

export interface ICompositeInputConfig {
	type?: CompositeInputType
	inputType?: 'text' | 'password' | 'email' | 'url' | 'tel' | 'search' | 'number'
	mask?: string
	placeholder?: string
	showClear?: boolean
	inputDataProvider?: ADataProvider
	inputLabelField?: string
	inputValueField?: string
	inputSearchbox?: boolean
	inputFormat?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}

export interface KCompositeInputProps {
	label?: string
	selectionValue: unknown
	inputValue: unknown
	modelValue?: ICompositeItem[]
	dataProvider: ADataProvider
	type?: CompositeInputType
	selectionSide?: SelectionSide
	inputType?: 'text' | 'password' | 'email' | 'url' | 'tel' | 'search' | 'number'
	mask?: string
	labelField?: string
	valueField?: string
	placeholder?: string
	inputPlaceholder?: string
	searchbox?: boolean
	inputFormat?: string
	showClear?: boolean
	teleportTo?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	inputConfigField?: string
	validateAll?: boolean
	singleValue?: boolean
}

export interface KCompositeInputEmits {
	(e: 'update:selectionValue' | 'update:inputValue', value: unknown): void
	(e: 'update:modelValue', value: ICompositeItem[]): void
}

export interface KContextMenuProps {
	isOpen: boolean
	x?: number
	y?: number
	teleportTo?: string
	target?: string | DomTargetLike
}

export interface KContextMenuEmits {
	(e: 'update:isOpen', value: boolean): void
}

export type KDataIteratorLayout = 'list' | 'grid'

export interface KDataIteratorProps {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: IKDatatableAction[]
	bulkActions?: IKDatatableAction[]
	loading?: boolean
	search?: string
	pageSize?: number
	itemsPerPage?: number
	currentPage?: number
	page?: number
	filter?: IDataFilter | null
	selectedRows?: TDataRow[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: TDataRow[]
	virtualScroll?: boolean
	itemHeight?: number | ((row: TDataRow, index: number) => number)
	gap?: number
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
	layout?: KDataIteratorLayout
	columns?: number | string
	showLayoutToggle?: boolean
}

export type KDataIteratorEmits = {
	(e: 'update:currentPage' | 'update:pageSize' | 'update:columns', value: number): void
	(e: 'update:search', query: string): void
	(e: 'update:selectedRows' | 'update:unselectedRows', rows: TDataRow[]): void
	(e: 'update:selectAll', selectAll: boolean): void
	(e: 'update:selectAllScope', scope: 'page' | 'dataset'): void
	(e: 'update:filter', value: IDataFilter | null): void
	(e: 'update:layout', layout: KDataIteratorLayout): void
}

export interface KDatatableProps {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: Array<IKDatatableAction>
	bulkActions?: Array<IKDatatableAction>
	cellSlots?: Record<string, unknown>
	headerSlots?: Record<string, unknown>
	columnHeaders?: Record<string, string>
	columnWidths?: Record<string, string>
	emptyStateText?: string
	emptyFilterStateText?: string
	currentPage?: number
	pageSize?: number
	sortList?: IDataSort[]
	filter?: IDataFilter | null
	selectedRows?: TDataRow[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: TDataRow[]
	virtualScroll?: boolean
	itemHeight?: number | ((row: TDataRow, index: number) => number)
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
}

export interface IKDatatableLogicOptions {
	defaultItemHeight?: MaybeRefOrGetter<number | undefined>
}

export type KDatatableSlot = Slot | Component | undefined
export type KDatatablePresetFilter = IDataFilter

export type KDatatableEmits = {
	(e: 'update:currentPage' | 'update:pageSize', value: number): void
	(e: 'update:sortList', sortList: IDataSort[]): void
	(e: 'update:filter', filter: IDataFilter | null): void
	(e: 'update:selectedRows' | 'update:unselectedRows', rows: TDataRow[]): void
	(e: 'update:selectAll', selectAll: boolean): void
	(e: 'update:selectAllScope', scope: 'page' | 'dataset'): void
}

export interface IDatePickerQuickPreset {
	id: string
	label: string
}

export type TDatePickerValueMode = 'date' | 'date-only'

export interface IDateParts {
	year: number
	month: number
	day: number
}

export interface KDatePickerProps {
	label?: string
	format: string
	day?: Date | string | (Date | string | null)[]
	modelValue?: Date | string | (Date | string | null)[]
	valueMode?: TDatePickerValueMode
	isOpen?: boolean
	showClear?: boolean
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	min?: Date | string | null
	max?: Date | string | null
	teleportTo?: string
	placeholder?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	align?: 'left' | 'right'
	range?: boolean
	viewCount?: number
}

export interface KDateTimePickerProps {
	label?: string
	format?: string
	timeFormat?: string
	day?: Date | string
	modelValue?: Date | string
	isOpen?: boolean
	showClear?: boolean
	timeStep?: number
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	teleportTo?: string
	placeholder?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}

export type KDropdownDirection = 'auto' | 'bottom' | 'top' | 'left' | 'right'
export type KDropdownAlign = 'left' | 'right' | 'top' | 'bottom'

export interface KDropdownProps {
	isOpen: boolean
	fullWidth: boolean
	anchorEl?: DomTargetLike
	teleportTo?: string
	align?: KDropdownAlign
	direction?: KDropdownDirection
	maxHeight?: number
}

export interface KDropdownEmits {
	(e: 'update:isOpen', value: boolean): void
}

export interface IGanttTask {
	id: string | number
	title: string
	startDate: Date | string | number
	endDate: Date | string | number
	color?: string
	appearance?: 'filled' | 'bordered' | 'dashed' | 'shaded'
	[key: string]: unknown
}

export interface IGanttResource {
	[key: string]: unknown
}

export interface IGanttTaskMapping {
	tasksField?: string
	startDate?: string
	endDate?: string
	color?: string
	title?: string
	taskTypeField?: string
	appearanceField?: string
}

export interface IGanttMarker {
	label: string
	position: number // percent 0-100
}

export interface KGanttProps {
	dataProvider: IDataProviderLike
	columns: ITreeViewColumn[]
	treeColumnIndex?: number
	bulkActions?: IKDatatableAction[]
	rowActions?: IKDatatableAction[]
	startDate?: Date | string | number
	endDate?: Date | string | number
	startingPoint?: Date | string | number
	endingPoint?: Date | string | number
	taskMapping?: IGanttTaskMapping
	editable?: boolean
	snapTo?: string
	resourceTypeField?: string
	taskTypeField?: string
	mode?: 'date' | 'numeric'
	inclusiveEndDate?: boolean
	virtualScroll?: boolean
	itemHeight?: number | ((row: TDataRow, index: number) => number)
	viewportHeight?: number
	buffer?: number
	selectedRows?: TDataRow[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: TDataRow[]
	filter?: IDataFilter | null
}

export interface KGridProps {
	direction?: 'row' | 'column'
	wrap?: 'wrap' | 'nowrap'
	flexChild?: boolean
	align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline'
	justify?: 'start' | 'center' | 'end' | 'space-between' | 'around' | 'evenly'
	noGap?: boolean
}

export interface KHourPickerProps {
	label?: string
	step?: number
	format?: string
	startHour?: string
	endHour?: string
	modelValue?: string
	placeholder?: string
	disabled?: boolean
	isOpen?: boolean
	showClear?: boolean
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}

export interface KHourSelectProps {
	label?: string
	step?: number
	format?: string
	startHour?: string
	endHour?: string
	modelValue?: string
}

export interface KIconProps {
	iconname?: string
	name?: string
	width?: number | string
	height?: number | string
	rotate?: number | string
}

export interface KLoaderProps {
	loading?: boolean
	overlay?: boolean
	size?: 'small' | 'medium' | 'large'
	label?: string
}

export interface KMaskTextboxProps {
	label?: string
	modelValue?: string
	placeholder?: string
	showClear?: boolean
	mask: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}

export interface KMaskTextboxEmits {
	(e: 'update:modelValue', value: string): void
}

export interface KModalProps {
	modelValue?: boolean
	closeOnOutsideClick?: boolean
}

export type KModalEmits = (e: 'update:modelValue', value: boolean) => void

export interface KMultiTabsTab {
	id: string
	title: string
	slotName?: string
	component?: Component | string
	props?: Record<string, unknown>
	content?: string
	isOpen?: boolean
}

export interface KMultiTabsGroup {
	id: string
	tabs: KMultiTabsTab[]
}

export type MultiTabsTab = KMultiTabsTab
export type MultiTabsGroup = KMultiTabsGroup

export interface KMultiTabsProps {
	modelValue?: readonly KMultiTabsGroup[]
}

export interface KMultiTabsEmits {
	(e: 'update:modelValue', value: KMultiTabsGroup[]): void
}

export interface KPaginationProps {
	dataProvider?: ADataProvider
	modelValue?: number
	currentPage?: number
	pageSize?: number
	totalItems?: number
	rowCountMeta?: IRowCountMeta | null
	maxVisiblePages?: number
	urlPageParam?: string
}

export type KPaginationEmits = {
	(e: 'update:modelValue' | 'update:currentPage' | 'update:pageSize' | 'change' | 'page-click', value: number): void
	(e: 'load-more'): void
}

export interface KPaginationPresetProps {
	dp?: ADataProvider
	currentPage: number
	totalPages: number
	getPageHref: (page: number) => string | undefined
	visiblePages: number[]
	showPrevButton: boolean
	showNextButton: boolean
	showFirstEllipsis: boolean
	showLastEllipsis: boolean
	pageClicked: (item: number) => void
	goToPrev: () => void
	goToNext: () => void
	goToFirst: () => void
	goToLast: () => void
	rowCountMeta?: IRowCountMeta | null
	isApproximate?: boolean
	hasMore?: boolean
	isRefillCapped?: boolean
	verifiedCount?: number
	showPagination?: boolean
	showTotalLabel?: boolean
	totalCountLabel?: string
	continueLoading?: () => void
}

export interface KPanelProps {
	title?: string
	noGap?: boolean
	flexContent?: boolean
	scrollable?: boolean
	type?: 'default' | 'primary' | 'danger' | 'success' | 'warning' | 'info'
}

export interface KRadioboxProps {
	label?: string
	value?: string
	disabled?: boolean
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}

export interface KRangeSliderProps {
	label?: string
	min?: number
	max?: number
	step?: number
	disabled?: boolean
	minValue?: number
	maxValue?: number
	modelValue?: [number, number] | number[]
}

export interface KSliderProps {
	label?: string
	min?: number
	max?: number
	step?: number
	disabled?: boolean
	value?: number
	modelValue?: number
}

export interface KTabItemProps {
	title: string
	isOpen?: boolean
	name?: string
	value?: string | number
}

export interface IKTabRegisteredItem {
	title: string
	isOpen?: boolean | string
	name?: string
	value?: string | number
}

export interface KTabsProps {
	modelValue?: number | string
	activeTab?: number | string
}

export interface KTabsEmits {
	(e: 'update:modelValue' | 'update:activeTab' | 'change', value: number | string): void
}

export type KTabsEmitFn = KTabsEmits

export interface KTextareaProps {
	label?: string
	modelValue: string
	placeholder?: string
	rows?: number
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}

export interface KTextareaEmits {
	(e: 'update:modelValue', value: string): void
}

export interface KTextboxProps {
	label?: string
	modelValue?: string
	placeholder?: string
	showClear?: boolean
	loading?: boolean
	type?: 'text' | 'password' | 'email' | 'url' | 'tel' | 'search' | 'number'
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}

export interface KTextboxEmits {
	(e: 'update:modelValue', value: string): void
}

export interface KTooltipProps {
	text: string
	position: 'top' | 'bottom' | 'left' | 'right'
	disabled: boolean
}

export interface KTreeProps {
	dataProvider: ADataProvider & Partial<ITreeDataProvider>
	labelField?: string
	iconField?: string
	idKey?: string
	disabled?: boolean
	multiSelect?: boolean
	isNodeSelected?: (node: TDataRow) => boolean
	selectable?: boolean
	searchtext?: string
	modelValue?: TSelectionModelValue
	selectedNode?: TSelectionModelValue
	expandedNodes?: Set<string | number> | (string | number)[]
	virtualScroll?: boolean
	itemHeight?: number | ((node: TDataRow, index: number) => number)
	viewportHeight?: number
	buffer?: number
	loading?: boolean
}

export type KTreeEmits = {
	(e: 'update:searchtext', val: string): void
	(e: 'update:modelValue' | 'update:selectedNode' | 'select' | 'node-click', val: unknown): void
	(e: 'update:expandedNodes', val: Set<string | number> | (string | number)[]): void
	(e: 'node-toggle', nodeId: string | number): void
}

export interface KTreePickerProps {
	label?: string
	modelValue?: TSelectionModelValue
	dataProvider: ADataProvider
	labelField: string
	valueField?: string
	placeholder?: string
	disabled?: boolean
	closeOnSelect?: boolean
	idKey?: string
	parentKey?: string
	iconField?: string
	loading?: boolean
	multiSelect?: boolean
	searchbox?: boolean
	searchPlaceholder?: string
	searchtext?: string
	expandedNodes?: Set<string | number> | (string | number)[]
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	isOptionsOpen?: boolean
	fullWidth?: boolean
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
}

export interface KTreePickerEmits {
	(e: 'update:modelValue', value: unknown): void
	(e: 'update:expandedNodes', value: Set<string | number> | (string | number)[]): void
	(e: 'update:scrollState', value: { loadedCount: number; hasMore: boolean; lastAppendedPage: number; totalCount: number }): void
	(e: 'update:isOptionsOpen', value: boolean): void
	(e: 'update:searchtext', value: string): void
	(e: 'node-toggle', nodeId: string | number): void
	(e: 'blur', event: FocusEvent): void
}

export interface IKTreePickerPresetRef {
	recalculateHeight?: () => void
	calculatedHeight?: number
}

export interface ITreeViewColumn {
	field: string
	header: string
	component?: string
	componentProps?: Record<string, unknown>
	width?: string
}

export interface KTreeViewProps {
	dataProvider: ADataProvider & Partial<ITreeDataProvider>
	columns: ITreeViewColumn[]
	treeColumnIndex: number
	parentKey: string
	idKey: string
	bulkActions?: IKDatatableAction[]
	rowActions?: IKDatatableAction[]
	expandedByDefault?: boolean
	headerSlots?: Record<string, unknown>
	cellSlots?: Record<string, unknown>
	selectedRows?: TDataRow[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: TDataRow[]
	filter?: IDataFilter | null
	expandedNodes?: Set<string | number> | (string | number)[]
	virtualScroll?: boolean
	itemHeight?: number | ((row: TDataRow, index: number) => number)
	viewportHeight?: number
	buffer?: number
}

export type KTreeViewEmits = {
	(e: 'update:selectedRows' | 'update:unselectedRows', value: TDataRow[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:filter', value: IDataFilter | null): void
	(e: 'update:expandedNodes', value: Set<string | number> | (string | number)[]): void
	(e: 'node-toggle', nodeId: string | number): void
}

// ============================================================================
// Standalone Vue 3 & Vite Plugin Types
// ============================================================================

export interface IKatluxComponentEntry {
	name: string
	filePath: string
}

export interface IKatluxAutoImportEntry {
	name: string
	from: string
}

export interface IKatluxVitePreset {
	name: string
	packageName?: string
	runtimeDir: string
	cssPath?: string
	componentsDir?: string
	componentPrefix?: string
	loaders?: Record<string, string>
}

export interface IKatluxViteBlock {
	name: string
	packageName?: string
	runtimeDir: string
	componentsDir: string
	componentPrefix?: string
	ignore?: string[]
	aliases?: Record<string, string>
}

export interface IKatluxViteOptions {
	presets?: Array<IKatluxVitePreset | string>
	blocks?: Array<IKatluxViteBlock | string>
	presetsDir?: string
	srcDir?: string
	dts?: boolean | string
	globalComponents?: boolean
	autoAiReference?: boolean
	injectMixins?: boolean
	injectBaseCss?: boolean
	autoImport?: boolean
}

export interface IKatluxVuePreset {
	name: string
	loaders?: Record<string, PresetComponentEntry>
	cssPath?: string
	install?: (app: import('vue').App) => void
}

export interface IKatluxVueBlock {
	name: string
	components?: Record<string, Component>
	install?: (app: import('vue').App) => void
}

export interface IKatluxVueOptions {
	katluxToolkit?: IKatluxToolkitConfig
	katluxProviders?: {
		locale?: string
		[key: string]: unknown
	}
	presets?: IKatluxVuePreset[]
	blocks?: IKatluxVueBlock[]
	components?: Record<string, Component>
	linkComponent?: Component | string | null
	i18n?: IKatluxRuntimeContext['i18n']
	toastPortal?: boolean
}


