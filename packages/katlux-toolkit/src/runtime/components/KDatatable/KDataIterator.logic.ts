import { ref, watch, computed, type Ref } from 'vue'
import { ADataProvider, EDataFilterOperator, type IDataFilter } from '@katlux/providers'
import { useDataProvider } from '../../composables/useDataProvider'
import { createLegacyEventEmitter } from '../../utils/deprecation'

export type KDataIteratorLayout = 'list' | 'grid'

export function normalizeIteratorColumns(value: number | string | undefined, fallback = 3): number {
	const parsed = Number(value)
	if (!Number.isFinite(parsed) || parsed < 1) {
		return fallback
	}
	return Math.floor(parsed)
}

export interface KDataIteratorProps {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	loading?: boolean
	search?: string
	pageSize?: number
	itemsPerPage?: number
	currentPage?: number
	page?: number
	filter?: IDataFilter | null
	selectedRows?: any[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: any[]
	virtualScroll?: boolean
	itemHeight?: number | ((row: any, index: number) => number)
	gap?: number
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
	layout?: KDataIteratorLayout
	columns?: number | string
	showLayoutToggle?: boolean
}

export type KDataIteratorEmits = {
	(e: 'update:currentPage', page: number): void
	(e: 'update:page', page: number): void
	(e: 'update:pageSize', size: number): void
	(e: 'update:itemsPerPage', size: number): void
	(e: 'update:search', query: string): void
	(e: 'update:selectedRows', rows: any[]): void
	(e: 'update:selectAll', selectAll: boolean): void
	(e: 'update:selectAllScope', scope: 'page' | 'dataset'): void
	(e: 'update:unselectedRows', rows: any[]): void
	(e: 'update:filter', value: IDataFilter | null): void
	(e: 'update:layout', layout: KDataIteratorLayout): void
	(e: 'update:columns', columns: number): void
	(e: 'page-change', page: number): void
	(e: 'search-change', query: string): void
}

export const KDataIteratorDefaultProps = {
	visibleFields: null,
	loading: false,
	search: '',
	pageSize: 10,
	currentPage: 1,
	virtualScroll: false,
	itemHeight: 60,
	gap: 10,
	viewportHeight: 500,
	buffer: 5,
	layout: 'list' as KDataIteratorLayout,
	columns: 3,
	showLayoutToggle: false
}

export function useKDataIteratorLogic(props: KDataIteratorProps, emit?: KDataIteratorEmits) {
	const emitWithLegacy = createLegacyEventEmitter('KDataIterator', emit)
	const {
		pageData,
		currentPage: dpCurrentPage,
		pageSize: dpPageSize,
		filter: dpFilter,
		loading: dpLoading,
		initialLoad: dpInitialLoad,
		setCurrentPage,
		setPageSize,
		setFilter
	} = useDataProvider(() => props.dataProvider)

	const selectedRows: Ref<any[]> = props.selectedRows !== undefined
		? ref(props.selectedRows)
		: ref([])
	const selectAll: Ref<boolean> = props.selectAll !== undefined
		? ref(props.selectAll)
		: ref(false)

	const idKey = computed(() => (props.dataProvider as any)?.idKey || 'id')
	const getRowId = (row: any) => row?.[idKey.value] ?? row?.id ?? row

	const pageRows = computed<any[]>((): any[] => {
		return (pageData.value as any[]) || []
	})

	// Two-way sync: watch external props and sync to provider
	watch([() => props.currentPage, () => props.page], ([cp, p]) => {
		const targetPage = cp ?? p
		if (targetPage !== undefined && targetPage !== dpCurrentPage.value) {
			setCurrentPage(targetPage)
		}
	})

	watch([() => props.pageSize, () => props.itemsPerPage], ([ps, ipp]) => {
		const targetSize = ps ?? ipp
		if (targetSize !== undefined && targetSize !== dpPageSize.value) {
			setPageSize(targetSize)
		}
	})

	watch(() => props.search, (newVal) => {
		if (newVal !== undefined) {
			emitWithLegacy('update:search', ['search-change'], newVal)
		}
	})

	watch(() => props.selectedRows, (val) => {
		if (val !== undefined && val !== selectedRows.value) {
			selectedRows.value = val
		}
	})

	watch(() => props.selectAll, (val) => {
		if (val !== undefined && val !== selectAll.value) {
			selectAll.value = val
		}
	})

	// Two-way sync: provider changes emit update events to parent
	watch(dpCurrentPage, (newVal) => {
		if (props.virtualScroll) return
		emitWithLegacy('update:currentPage', ['update:page', 'page-change'], newVal)
	})

	watch(dpPageSize, (newVal) => {
		emitWithLegacy('update:pageSize', ['update:itemsPerPage'], newVal)
	})

	watch(dpFilter, (newVal, oldVal) => {
		if (JSON.stringify(newVal) !== JSON.stringify(oldVal)) {
			if (selectAll.value) {
				selectAll.value = false
				selectedRows.value = []
				emit?.('update:selectAll', false)
				emit?.('update:selectedRows', [])
			}
			emit?.('update:filter', newVal)
		}
	}, { deep: true })

	let lastSyncedSelectAll: boolean = Boolean(selectAll.value)

	// When selectAll is toggled by user:
	watch(() => selectAll.value, (newVal) => {
		if (newVal === lastSyncedSelectAll) return
		lastSyncedSelectAll = newVal
		selectedRows.value = []
		emit?.('update:selectedRows', selectedRows.value)
		emit?.('update:selectAll', newVal)
	})

	// When selectedRows change, emit
	watch(() => selectedRows.value, (newVal) => {
		emit?.('update:selectedRows', newVal || [])
	})

	const activeLayout = ref<KDataIteratorLayout>(props.layout === 'grid' ? 'grid' : 'list')
	const activeColumns = ref<number>(normalizeIteratorColumns(props.columns, 3))

	watch(() => props.layout, (val) => {
		if (val === 'grid' || val === 'list') {
			activeLayout.value = val
		}
	})

	watch(() => props.columns, (val) => {
		if (val !== undefined) {
			activeColumns.value = normalizeIteratorColumns(val, 3)
		}
	})

	const setLayout = (nextLayout: KDataIteratorLayout) => {
		const normalized: KDataIteratorLayout = nextLayout === 'grid' ? 'grid' : 'list'
		activeLayout.value = normalized
		emit?.('update:layout', normalized)
	}

	const setColumns = (nextColumns: number | string) => {
		const normalized = normalizeIteratorColumns(nextColumns, 3)
		activeColumns.value = normalized
		emit?.('update:columns', normalized)
	}

	return {
		selectedRows,
		selectAll,
		activeLayout,
		activeColumns,
		pageData: pageRows,
		currentPage: dpCurrentPage,
		pageSize: dpPageSize,
		loading: dpLoading,
		initialLoad: dpInitialLoad,
		setCurrentPage,
		setPageSize,
		setLayout,
		setColumns
	}
}
