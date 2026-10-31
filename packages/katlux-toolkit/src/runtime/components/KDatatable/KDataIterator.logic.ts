import { ref, watch, computed, isRef, type Ref } from 'vue'
import { ADataProvider, EDataFilterOperator, type IDataFilter } from '@katlux/providers'
import { useDataProvider } from '../../composables/useDataProvider'

export interface KDataIteratorProps {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	loading?: boolean
	search?: string
	itemsPerPage?: number
	pageSize?: number
	page?: number
	currentPage?: number
	filter?: IDataFilter | null
	selectedRows?: any[]
	selectAll?: boolean
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
}

export type KDataIteratorEmits = {
	(e: 'update:page', page: number): void
	(e: 'update:currentPage', page: number): void
	(e: 'update:itemsPerPage', size: number): void
	(e: 'update:pageSize', size: number): void
	(e: 'update:search', query: string): void
	(e: 'update:selectedRows', rows: any[]): void
	(e: 'update:selectAll', selectAll: boolean): void
	(e: 'update:filter', value: IDataFilter | null): void
	(e: 'page-change', page: number): void
	(e: 'search-change', query: string): void
}

export const KDataIteratorDefaultProps = {
	visibleFields: null,
	loading: false,
	search: '',
	itemsPerPage: 10,
	page: 1,
	virtualScroll: false,
	itemHeight: 60,
	viewportHeight: 500,
	buffer: 5
}

export function useKDataIteratorLogic(props: KDataIteratorProps, emit?: KDataIteratorEmits) {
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
	} = useDataProvider(props.dataProvider)

	const selectedRows: Ref<any[]> = props.selectedRows !== undefined
		? ref(props.selectedRows)
		: ref([])
	const selectAll: Ref<boolean> = props.selectAll !== undefined
		? ref(props.selectAll)
		: ref(false)

	const idKey = (props.dataProvider as any)?.idKey || 'id'
	const getRowId = (row: any) => row?.[idKey] ?? row?.id ?? row

	const pageRows = computed<any[]>((): any[] => {
		if (props.dataProvider?.pageData && isRef(props.dataProvider.pageData)) {
			return (props.dataProvider.pageData.value as any[]) || []
		}
		return (pageData.value as any[]) || []
	})

	// Two-way sync: watch external props and sync to provider
	watch([() => props.page, () => props.currentPage], ([p, cp]) => {
		const targetPage = p ?? cp
		if (targetPage !== undefined && targetPage !== dpCurrentPage.value) {
			setCurrentPage(targetPage)
		}
	})

	watch([() => props.itemsPerPage, () => props.pageSize], ([ipp, ps]) => {
		const targetSize = ipp ?? ps
		if (targetSize !== undefined && targetSize !== dpPageSize.value) {
			setPageSize(targetSize)
		}
	})

	watch(() => props.search, (newVal) => {
		if (newVal !== undefined) {
			emit?.('update:search', newVal)
			emit?.('search-change', newVal)
		}
	})

	watch(() => props.selectedRows, (val) => {
		if (val !== undefined && val !== selectedRows.value) {
			selectedRows.value = val
		}
	}, { deep: true })

	watch(() => props.selectAll, (val) => {
		if (val !== undefined && val !== selectAll.value) {
			selectAll.value = val
		}
	})

	// Two-way sync: provider changes emit update events to parent
	watch(dpCurrentPage, (newVal) => {
		if (props.virtualScroll) return
		emit?.('update:page', newVal)
		emit?.('update:currentPage', newVal)
		emit?.('page-change', newVal)
	})

	watch(dpPageSize, (newVal) => {
		emit?.('update:itemsPerPage', newVal)
		emit?.('update:pageSize', newVal)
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
	}, { deep: true })

	return {
		selectedRows,
		selectAll,
		pageData: pageRows,
		currentPage: dpCurrentPage,
		pageSize: dpPageSize,
		loading: dpLoading,
		initialLoad: dpInitialLoad,
		setCurrentPage,
		setPageSize
	}
}
