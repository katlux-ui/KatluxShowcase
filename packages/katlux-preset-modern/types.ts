import type { ADataProvider, CFlatClientDataProvider, IKDatatableAction, IRowCountMeta, TDataRow } from '@katlux/providers'
import type { KDatatablePresetFilter, KDatatableSlot } from '@katlux/toolkit/types'

// ============================================================================
// Nuxt Module Options
// ============================================================================

export type ModuleOptions = Record<string, unknown>

// ============================================================================
// Shared Component Helper Types
// ============================================================================

export type TButtonClassItem = string | Record<string, boolean | undefined>
export type TValidationState = 'success' | 'warning' | 'error' | null

// ============================================================================
// Component Props & Emits
// ============================================================================

export interface KBulkActionsProps {
	bulkActions: IKDatatableAction[]
	selectedRows: TDataRow[]
	selectAll: boolean
	selected?: IKDatatableAction | null
	dp: CFlatClientDataProvider
	doAction: (action: IKDatatableAction | null | undefined) => void
}

export type KBulkActionsEmits = {
	(e: 'update:selected', value: IKDatatableAction | null | undefined): void
}

export interface KButtonProps {
	isLink: boolean
	isDisabled: boolean
	buttonClasses: TButtonClassItem | TButtonClassItem[]
	onClick: (e?: MouseEvent) => void
	href?: string
	loading?: boolean
}

export interface KCheckboxProps {
	model?: unknown
	modelValue?: unknown
	checkboxValue?: unknown
	isDisabled?: boolean
	label?: string
	validation?: TValidationState
	validationText?: string
	idKey?: string
	indeterminate?: boolean
}

export type KCheckboxEmits = {
	(e: 'update:model' | 'update:modelValue', value: unknown): void
	(e: 'update:indeterminate', value: boolean): void
	(e: 'blur', event: FocusEvent): void
}

export interface KDatatableProps {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: Array<IKDatatableAction>
	bulkActions?: Array<IKDatatableAction>
	selectedRows?: TDataRow[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: TDataRow[]
	currentPage?: number
	pageSize?: number
	effectivePageSize?: number
	cellSlots?: Record<string, KDatatableSlot>
	headerSlots?: Record<string, KDatatableSlot>
	columnHeaders?: Record<string, string>
	columnWidths?: Record<string, string>
	emptyStateText?: string
	emptyFilterStateText?: string
	virtualScroll?: boolean
	itemHeight?: number | ((row: TDataRow, index: number) => number)
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
	datatableItems?: TDataRow[]
	inMemoryDatasetRows?: TDataRow[]
	displayRows?: TDataRow[]
	startIndex?: number
	topSpacerHeight?: number
	bottomSpacerHeight?: number
	containerCssVars?: Record<string, string>
	rowIdKey?: string
	getRowKey?: (row: TDataRow | object | string | number | null | undefined, index: number) => string | number
	isRowSelected?: (row: TDataRow | object | string | number) => boolean
	isRowIndeterminate?: (row: TDataRow | object | string | number) => boolean
	isAllSelected?: boolean
	isIndeterminate?: boolean
	handleSelectAll?: () => void
	toggleRow?: (row: TDataRow | object | string | number) => void
	focusedIndex?: number
	handleKeyDown?: (e: KeyboardEvent) => void
	bindContainerRef?: (el: unknown) => void
	onScroll?: (e: Event | UIEvent) => void
	isLoading?: boolean
	error?: unknown
	retry?: () => Promise<void> | void
	dpRowCount?: number
	dpRowCountMeta?: IRowCountMeta | null
	isRowCountApproximate?: boolean
	dpFilter?: KDatatablePresetFilter | null
	dpFields?: string[]
	activeFilter?: KDatatablePresetFilter | null
	isCellEncrypted?: (val: unknown) => boolean
	setCurrentPage?: (page: number) => void
	setPageSize?: (size: number) => void
	continueLoading?: () => void
}

export type KDatatableEmits = {
	(e: 'update:selectedRows' | 'update:unselectedRows', value: TDataRow[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:currentPage' | 'update:pageSize', value: number): void
}

export interface KMaskTextboxProps {
	label?: string
	maskedValue: string
	placeholder: string
	showClear: boolean
	mask: string
	validation?: TValidationState
	validationText?: string
}

export type KMaskTextboxEmits = {
	(e: 'update:maskedValue', value: string): void
	(e: 'clear'): void
}

export interface KPaginationProps {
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

export interface KRadioboxProps {
	modelValue?: unknown
	model?: unknown
	value?: unknown
	disabled?: boolean
	label?: string
	validation?: TValidationState
	validationText?: string
}

export type KRadioboxEmits = {
	(e: 'update:modelValue' | 'update:model', value: unknown): void
}

export interface KRangeSliderProps {
	label?: string
	rangeMin: number
	rangeMax: number
	rangeStep: number
	isDisabled: boolean
	currentMinValue: number
	currentMaxValue: number
	minPercent: number
	maxPercent: number
}

export type KRangeSliderEmits = {
	(e: 'update:minValue' | 'update:maxValue', value: number): void
}

export interface KSliderProps {
	label?: string
	rangeMin: number
	rangeMax: number
	rangeStep: number
	isDisabled: boolean
	currentValue: number
	valuePercent: number
}

export type KSliderEmits = {
	(e: 'update:value', value: number): void
}

export interface KTextareaProps {
	placeholder: string
	rows: number
	label?: string
	validation?: TValidationState
	validationText?: string
}

export interface KTextboxProps {
	label?: string
	text: string | number
	showClear: boolean
	clear: () => void
	loading?: boolean
	placeholder: string
	type: string
	validation?: TValidationState
	validationText?: string
}

export type KTextboxEmits = {
	(e: 'update:text', value: string): void
}
