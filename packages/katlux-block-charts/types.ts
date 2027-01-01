import type { ComputedRef, Ref, ShallowRef } from 'vue'
import type { IDataFilter, IDataSort } from '@katlux/providers'

// ============================================================================
// Nuxt Module Options
// ============================================================================

export type ModuleOptions = Record<string, unknown>

// ============================================================================
// Core Chart Data & Provider Types
// ============================================================================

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

// ============================================================================
// Composable Contexts & Options
// ============================================================================

export interface IChartAnimationContext {
	progress: Ref<number>
	animate: () => void
	stop: () => void
}

export type TScaleMode = 'linear' | 'logarithmic' | 'time'

export interface IChartAxesOptions<T = TChartRecord> {
	items: Ref<T[]>
	xField: Ref<string>
	yField: Ref<string>
	width: Ref<number>
	height: Ref<number>
	scale: Ref<number>
	panOffset: Ref<{ x: number; y: number }>
	padding?: { top: number; right: number; bottom: number; left: number }
	scaleMode?: TScaleMode
	xValueGetter?: (item: T, index: number) => number
}

export interface IChartAxesContext {
	xMin: ComputedRef<number>
	xMax: ComputedRef<number>
	yMin: ComputedRef<number>
	yMax: ComputedRef<number>
	plotLeft: number
	plotTop: number
	plotWidth: ComputedRef<number>
	plotHeight: ComputedRef<number>
	toX: (value: number) => number
	toY: (value: number) => number
	fromX: (px: number) => number
}

export interface IChartCanvasContext {
	canvas: Ref<HTMLCanvasElement | null>
	ctx: Ref<CanvasRenderingContext2D | null>
	width: Ref<number>
	height: Ref<number>
	dpr: Ref<number>
	resizeTick: Ref<number>
	clear: (color?: string) => void
	setupCanvas: (el: HTMLCanvasElement) => void
}

export interface IChartDataContext<T = TChartRecord> {
	items: ShallowRef<T[]>
	loading: Ref<boolean>
	error: Ref<string | null>
	reload: () => Promise<void>
}

export interface IUseChartDataOptions {
	/**
	 * When true (default for server providers with `fetchAll()`), automatically requests
	 * the full unpaginated dataset from server providers (e.g. by invoking `provider.fetchAll()`).
	 * Accepts a static boolean, Ref<boolean>, or getter `() => boolean`.
	 * Set to `false` to opt out and use paginated data only.
	 */
	fetchAll?: boolean | Ref<boolean> | (() => boolean)
	/**
	 * Optional callback invoked when the resolved error state changes (or starts non-null).
	 */
	onError?: (error: string | null) => void
}

export interface IChartExportContext {
	exportPng: (canvas: HTMLCanvasElement, filename?: string) => void
	exportSvg: (svgEl: SVGSVGElement, filename?: string, canvas?: HTMLCanvasElement | null) => void
}

export interface ITooltipState<T = TChartRecord> {
	visible: boolean
	x: number
	y: number
	content: string
	item: T | null
	index: number
}

export interface IChartSvgContext<T = TChartRecord> {
	hoveredIndex: Ref<number>
	tooltipState: Ref<ITooltipState<T>>
	showTooltip: (x: number, y: number, content: string, item: T | null, index: number) => void
	hideTooltip: () => void
	setHovered: (index: number) => void
}

export interface IViewportState {
	scale: Ref<number>
	panOffset: Ref<{ x: number; y: number }>
	isDragging: Ref<boolean>
	canPan: Ref<boolean>
}

export interface IChartViewportContext extends IViewportState {
	zoomTo: (newScale: number, anchorX?: number) => void
	zoomIn: () => void
	zoomOut: () => void
	resetZoom: () => void
	onWheel: (e: WheelEvent) => void
	onMouseDown: (e: MouseEvent) => void
	onMouseMove: (e: MouseEvent) => void
	onMouseUp: (e: MouseEvent) => void
	onMouseLeave: (e: MouseEvent) => void
}

// ============================================================================
// Canvas & Series Helper Types
// ============================================================================

export type TXAxisType = 'datetime' | 'category' | 'linear'

export interface IXYAxesDrawParams {
	axes: IChartAxesContext
	xAxisType: TXAxisType
	isAllMidnight: boolean
	categoryList: string[]
	yMin: number
	yMax: number
	toY: (val: number) => number
	xAxisTitle?: string
	yAxisTitle?: string
}

export interface IBarRect<T = TChartRecord> {
	x: number
	y: number
	w: number
	h: number
	item: T
	label: string
}

export interface IBarChartDrawParams<T = TChartRecord> {
	ctx: CanvasRenderingContext2D
	plotLeft: number
	plotTop: number
	plotWidth: number
	plotHeight: number
	progress: number
	orientation: 'vertical' | 'horizontal'
	mode: 'simple' | 'stacked' | 'clustered'
	visibleCategories: string[]
	groups: string[]
	categoryMap: Map<string, T[]>
	groupField: string
	valueField: string
	minValue: number
	valueRange: number
	colors: string[]
	hoveredIndex: number
	showLegend: boolean
	xAxisTitle?: string
	yAxisTitle?: string
}

export interface ISortedSeriesPoint<T = TChartRecord> {
	item: T
	index: number
	xVal: number
	yVal: number
}

export interface IXYSeriesOptions<T = TChartRecord> {
	items: Ref<T[]>
	xField: Ref<string>
	yField: Ref<string>
	seriesField: Ref<string>
}

// ============================================================================
// Component Props & Emits
// ============================================================================

export interface KChartBaseProps {
	dataProvider?: TChartDataProviderInput
	fetchAll?: boolean
	colors?: string[]
	backgroundColor?: string
	showLegend?: boolean
}

export interface KChartXYProps extends KChartBaseProps {
	xField?: string
	yField?: string
	seriesField?: string
	animated?: boolean
	zoomable?: boolean
	wheelNavigation?: boolean
	maxZoom?: number
	xAxisTitle?: string
	yAxisTitle?: string
}

export interface KAreaChartProps extends KChartXYProps {
	stacked?: boolean
}

export type KLineChartProps = KChartXYProps

export interface KScatterChartProps extends KChartXYProps {
	sizeField?: string
	labelField?: string
}

export interface KBarChartProps extends KChartBaseProps {
	categoryField?: string
	valueField?: string
	groupField?: string
	orientation?: 'vertical' | 'horizontal'
	mode?: 'simple' | 'clustered' | 'stacked'
	animated?: boolean
	zoomable?: boolean
	wheelNavigation?: boolean
	maxZoom?: number
	xAxisTitle?: string
	yAxisTitle?: string
}

export interface KHeatMapProps extends KChartBaseProps {
	rowField?: string
	columnField?: string
	valueField?: string
	colorLow?: string
	colorHigh?: string
	xAxisTitle?: string
	yAxisTitle?: string
}

export interface KPieChartProps extends KChartBaseProps {
	labelField?: string
	valueField?: string
	donut?: boolean
	animated?: boolean
	title?: string
}

export interface KChartPointEmits {
	'click-point': [item: TChartRecord, index: number]
	'hover-point': [item: TChartRecord, index: number]
	'error': [error: string | null]
}

export interface KChartInteractiveEmits extends KChartPointEmits {
	'zoom-change': [scale: number]
	'pan-change': [offset: { x: number; y: number }]
}

export interface KChartExposedMethods {
	reload: () => Promise<void> | void
	exportPng: () => void
	exportSvg: () => void
}

export interface KChartZoomableExposedMethods extends KChartExposedMethods {
	zoomIn: () => void
	zoomOut: () => void
	resetZoom: () => void
}
