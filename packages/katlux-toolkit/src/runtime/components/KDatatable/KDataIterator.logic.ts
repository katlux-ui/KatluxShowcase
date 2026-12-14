import { ref, watch, computed, type Ref } from 'vue'
import type { TDataRow } from '@katlux/providers'
import type { KDataIteratorLayout, KDataIteratorProps, KDataIteratorEmits } from '../../../../types'
import { useDataProvider } from '../../composables/useDataProvider'
import { areRowArraysEqual } from './KDatatable.logic'

export type { KDataIteratorLayout, KDataIteratorProps, KDataIteratorEmits } from '../../../../types'

export function normalizeIteratorColumns(value: number | string | undefined, fallback = 3): number {
	const parsed = Number(value)
	if (!Number.isFinite(parsed) || parsed < 1) {
		return fallback
	}
	return Math.floor(parsed)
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
	const {
		pageData,
		currentPage: dpCurrentPage,
		pageSize: dpPageSize,
		filter: dpFilter,
		loading: dpLoading,
		initialLoad: dpInitialLoad,
		setCurrentPage,
		setPageSize
	} = useDataProvider(() => props.dataProvider)

	const selectedRows: Ref<TDataRow[]> = props.selectedRows !== undefined
		? ref(props.selectedRows)
		: ref([])
	const selectAll: Ref<boolean> = props.selectAll !== undefined
		? ref(props.selectAll)
		: ref(false)

	const pageRows = computed<TDataRow[]>((): TDataRow[] => {
		return (pageData.value as TDataRow[]) || []
	})

	// Two-way sync: watch external props and sync to provider
	watch([() => props.pageSize, () => props.itemsPerPage], ([ps, ipp]) => {
		const targetSize = ps ?? ipp
		if (targetSize !== undefined && targetSize !== dpPageSize.value) {
			setPageSize(targetSize)
		}
	}, { immediate: true })

	watch([() => props.currentPage, () => props.page], ([cp, p]) => {
		const targetPage = cp ?? p
		if (targetPage !== undefined && targetPage !== dpCurrentPage.value) {
			setCurrentPage(targetPage)
		}
	}, { immediate: true })

	watch(() => props.search, (newVal) => {
		if (newVal !== undefined) {
			emit?.('update:search', newVal)
		}
	})

	watch(() => props.selectedRows, (val) => {
		if (val !== undefined && !areRowArraysEqual(val, selectedRows.value)) {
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
		emit?.('update:currentPage', newVal)
	})

	watch(dpPageSize, (newVal) => {
		emit?.('update:pageSize', newVal)
	})

	watch(dpFilter, (newVal, oldVal) => {
		if (JSON.stringify(newVal) !== JSON.stringify(oldVal)) {
			if (selectAll.value) {
				selectAll.value = false
				selectedRows.value = []
			}
			emit?.('update:filter', newVal)
		}
	}, { deep: true })

	let lastSyncedSelectAll: boolean = Boolean(selectAll.value)
	let hasPresetSelectedRowsUpdate = false
	let lastEmittedSelectedRows: TDataRow[] | undefined

	const setSelectedRowsFromPreset = (val: TDataRow[]) => {
		if (val !== selectedRows.value) {
			hasPresetSelectedRowsUpdate = true
			selectedRows.value = val
		}
	}

	// When selectAll is toggled by user:
	watch(() => selectAll.value, (newVal) => {
		if (newVal === lastSyncedSelectAll) return
		lastSyncedSelectAll = newVal
		const skipSelectedSync = hasPresetSelectedRowsUpdate
		hasPresetSelectedRowsUpdate = false
		if (!skipSelectedSync) {
			selectedRows.value = []
		}
		emit?.('update:selectAll', newVal)
	})

	// When selectedRows change, emit
	watch(() => selectedRows.value, (newVal) => {
		if (hasPresetSelectedRowsUpdate) {
			queueMicrotask(() => {
				hasPresetSelectedRowsUpdate = false
			})
		}
		const normalized = newVal || []
		if (areRowArraysEqual(normalized, lastEmittedSelectedRows)) return
		lastEmittedSelectedRows = [...normalized]
		emit?.('update:selectedRows', normalized)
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
		setColumns,
		setSelectedRowsFromPreset
	}
}
