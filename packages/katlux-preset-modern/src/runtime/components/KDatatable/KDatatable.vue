<template lang="pug">
.k-datatable.modern-datatable(
	:class="{ 'is-virtual-scroll': props.virtualScroll }"
	:style="rootStyle"
	role="region"
	:aria-label="t('Data Table')"
)
	.header(v-if="props.bulkActions && props.bulkActions.length > 0 && (selectedRows.length > 0 || selectAll)")
		.selected-count {{ selectedInfoText }}
		KBulkActions.bulk-actions(:bulkActions="props.bulkActions" :selectedRows="selectedRows" :selectAll="selectAll" :unselectedRows="unselectedRows" :totalCount="dpRowCount" :filter="dpFilter")
	
	.k-datatable-wrapper(
		ref="containerRef"
		@scroll="props.virtualScroll ? onScroll($event) : undefined"
		@keydown="handleKeyDown"
		:tabindex="props.virtualScroll ? 0 : undefined"
	)
		.loading-overlay(v-if="isLoading")
			.spinner
		
		table(role="grid" :aria-busy="isLoading")
			thead
				tr
					th.check-cell(v-if="props.bulkActions && props.bulkActions.length > 0")
						KCheckbox(
							:model-value="isAllSelected"
							:indeterminate="isIndeterminate"
							@update:model-value="handleSelectAll"
						)
					th(v-for="field in visibleFields || props.dataProvider.fields" :key="field" :data-field="field" :style="getColumnStyle(field)")
						component(v-if="getHeaderSlot(field)" :is="getHeaderSlot(field)" :field="field")
						span(v-else) {{ columnHeaders?.[field] ?? field }}
					th.actions-cell(v-if="props.rowActions && props.rowActions.length > 0") {{ t('Actions') }}
			
			tbody
				tr.empty-row(v-if="!isLoading && (!datatableItems || datatableItems.length === 0)")
					td.empty-state(:colspan="totalColspan")
						span(v-if="dpFilter?.active") {{ props.emptyFilterStateText || t('No result found for filter') }}
						span(v-else) {{ props.emptyStateText || t('No result') }}
				tr.k-virtual-spacer.is-top(
					v-if="props.virtualScroll && topSpacerHeight > 0"
					:style="{ '--spacer-height': topSpacerHeight + 'px' }"
					role="presentation"
				)
					td(:colspan="totalColspan")
				tr(
					v-for="(row, index) in displayRows"
					:key="getRowKey(row, index)"
					:class="{ 'selected': isRowSelected(row), 'active-focus': focusedIndex === (props.virtualScroll ? startIndex + index : index) }"
				)
					td.check-cell(v-if="props.bulkActions && props.bulkActions.length > 0")
						KCheckbox(:model-value="isRowSelected(row)" @update:model-value="toggleRow(row)" :idKey="rowIdKey")
					td(v-for="visibleField in visibleFields || props.dataProvider.fields" :key="visibleField" :data-field="visibleField" :style="getColumnStyle(visibleField)")
						span.cell-skeleton(v-if="row?.__encrypted || isCellEncrypted(row?.[visibleField])" aria-hidden="true")
						component(v-else-if="getCellSlot(visibleField)" :is="getCellSlot(visibleField)" :row="row" :field="visibleField" :value="row[visibleField]")
						span(v-else) {{ row[visibleField] }}
					td.actions-cell(v-if="props.rowActions && props.rowActions.length > 0")
						.action-buttons
							template(v-for="rowAction in props.rowActions" :key="rowAction.label")
								KTooltip(
									v-if="!rowAction.visible || rowAction.visible(row)"
									:text="rowAction.label"
									:disabled="!rowAction.iconOnly"
								)
									KButton.action-btn(
										:type="rowAction.type || 'default'"
										:iconOnly="rowAction.iconOnly"
										size="small" 
										@click="rowAction.action(row)"
									)
										template(#icon v-if="rowAction.icon")
											KIcon(:iconname="rowAction.icon" :width="16" :height="16")
										template(#default v-if="!rowAction.iconOnly") {{ rowAction.label }}
				tr.k-virtual-spacer.is-bottom(
					v-if="props.virtualScroll && bottomSpacerHeight > 0"
					:style="{ '--spacer-height': bottomSpacerHeight + 'px' }"
					role="presentation"
				)
					td(:colspan="totalColspan")

	.footer(v-if="!props.virtualScroll")
		KPagination.pagination(:dataProvider="props.dataProvider" :urlPageParam="props.urlPageParam")
</template>

<script setup lang="ts">
import { ref, computed, isRef, watch, shallowRef } from 'vue'
import { ADataProvider, isEncrypted } from '@katlux/providers'
import type { IKDatatableAction } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useDataProvider } from '#toolkit/composables/useDataProvider'
import { useVirtualScroll } from '#toolkit/composables/useVirtualScroll'

const { t } = useKatluxI18n()

const props = withDefaults(defineProps<{
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: Array<IKDatatableAction>
	bulkActions?: Array<IKDatatableAction>
	selectedRows?: any[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: any[]
	currentPage?: number
	pageSize?: number
	cellSlots?: Record<string, any>
	headerSlots?: Record<string, any>
	columnHeaders?: Record<string, string>
	columnWidths?: Record<string, string>
	emptyStateText?: string
	emptyFilterStateText?: string
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
}>(), {
	visibleFields: null,
	rowActions: () => [],
	bulkActions: () => [],
	selectedRows: () => [],
	selectAll: false,
	selectAllScope: undefined,
	unselectedRows: () => [],
	cellSlots: undefined,
	headerSlots: undefined,
	columnHeaders: undefined,
	columnWidths: undefined,
	emptyStateText: '',
	emptyFilterStateText: '',
	virtualScroll: false,
	itemHeight: 50,
	viewportHeight: 500,
	buffer: 5,
	urlPageParam: undefined,
})

const emit = defineEmits<{
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:unselectedRows', value: any[]): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:currentPage', value: number): void
	(e: 'update:pageSize', value: number): void
}>()

// Bi-directional binding helpers
const selectedRows = computed({
	get: () => props.selectedRows || [],
	set: (val) => emit('update:selectedRows', val)
})

const selectAll = computed({
	get: () => props.selectAll || false,
	set: (val) => emit('update:selectAll', val)
})

const unselectedRows = computed({
	get: () => props.unselectedRows || [],
	set: (val) => emit('update:unselectedRows', val)
})

const effectiveSelectAllScope = computed<'page' | 'dataset'>(() => {
	if (props.virtualScroll) {
		if (props.selectAllScope === 'page') {
			console.warn('[KDatatable] virtualScroll is enabled with selectAllScope="page". Overriding selectAllScope to "dataset" because page-scoped selection is incompatible with virtual scrolling.')
		}
		return 'dataset'
	}
	return props.selectAllScope || 'page'
})

const effectivePageSize = computed(() => {
	const ps = props.pageSize ?? props.dataProvider?.pageSize
	return isRef(ps) ? ps.value : ((ps as any)?.value ?? ps ?? 10)
})

const getRowKey = (row: any, index: number): string | number => {
	const idKey = (props.dataProvider as any)?.idKey || 'id'
	if (row && row[idKey] !== undefined && row[idKey] !== null) {
		return row[idKey]
	}
	if (row && row.id !== undefined && row.id !== null) {
		return row.id
	}
	if (row && row._id !== undefined && row._id !== null) {
		return row._id
	}
	return props.virtualScroll ? startIndex.value + index : index
}

const selectedRowIds = computed(() => {
	const idKey = (props.dataProvider as any)?.idKey || 'id'
	const set = new Set<any>()
	for (const r of selectedRows.value || []) {
		const id = r?.[idKey] ?? r?.id ?? r?._id ?? r
		set.add(id)
		set.add(r)
	}
	return set
})

const unselectedRowIds = computed(() => {
	const idKey = (props.dataProvider as any)?.idKey || 'id'
	const set = new Set<any>()
	for (const r of unselectedRows.value || []) {
		const id = r?.[idKey] ?? r?.id ?? r?._id ?? r
		set.add(id)
		set.add(r)
	}
	return set
})

const rowIdKey = computed(() => (props.dataProvider as any)?.idKey || 'id')

const pageSelectedCount = computed(() => {
	if (!datatableItems.value || datatableItems.value.length === 0) return 0
	let count = 0
	const ids = selectedRowIds.value
	const idKey = (props.dataProvider as any)?.idKey || 'id'
	for (const r of datatableItems.value) {
		const id = r?.[idKey] ?? r?.id ?? r?._id ?? r
		if (ids.has(id) || ids.has(r)) count++
	}
	return count
})

const isAllSelected = computed(() => {
	const total = datatableItems.value.length
	if (total === 0) return false
	if (effectiveSelectAllScope.value === 'dataset') {
		return selectAll.value === true && unselectedRows.value.length === 0
	}
	return pageSelectedCount.value === total
})

const isIndeterminate = computed(() => {
	const total = datatableItems.value.length
	if (total === 0) return false
	if (effectiveSelectAllScope.value === 'dataset') {
		if (selectAll.value === true) {
			return unselectedRows.value.length > 0
		}
		return (selectedRows.value && selectedRows.value.length > 0)
	}
	return pageSelectedCount.value > 0 && pageSelectedCount.value < total
})

const selectedInfoText = computed(() => {
	const excluded = unselectedRows.value?.length || 0
	if (selectAll.value) {
		if (dpRowCount?.value !== undefined) {
			const count = Math.max(0, dpRowCount.value - excluded)
			if (excluded > 0) {
				return t('{count} items selected ({excluded} excluded)', { count, excluded })
			}
			return t('{count} items selected', { count })
		}
		if (excluded > 0) {
			return t('All items selected ({count} excluded)', { count: excluded })
		}
		return t('All items selected')
	}
	return t('{count} items selected', { count: selectedRows.value?.length || 0 })
})

const handleSelectAll = () => {
	const total = datatableItems.value.length
	if (total === 0) return

	if (effectiveSelectAllScope.value === 'dataset') {
		if (isAllSelected.value) {
			selectAll.value = false
			unselectedRows.value = []
			selectedRows.value = []
		} else {
			selectAll.value = true
			unselectedRows.value = []
			selectedRows.value = []
		}
		return
	}

	// page scope: retain selections from other pages
	const idKey = (props.dataProvider as any)?.idKey || 'id'
	if (isAllSelected.value) {
		const pageIdSet = new Set(datatableItems.value.map((r: any) => r?.[idKey] ?? r?.id ?? r?._id ?? r))
		selectedRows.value = (selectedRows.value || []).filter((r: any) => {
			const id = r?.[idKey] ?? r?.id ?? r?._id ?? r
			return !pageIdSet.has(id) && !pageIdSet.has(r)
		})
		unselectedRows.value = []
		selectAll.value = false
	} else {
		const existingIds = selectedRowIds.value
		const toAdd = datatableItems.value.filter((r: any) => {
			const id = r?.[idKey] ?? r?.id ?? r?._id ?? r
			return !existingIds.has(id) && !existingIds.has(r)
		})
		selectedRows.value = [...(selectedRows.value || []), ...toAdd]
		unselectedRows.value = []
		selectAll.value = false
	}
}

const isRowSelected = (row: any) => {
	const idKey = (props.dataProvider as any)?.idKey || 'id'
	const rowId = row?.[idKey] ?? row?.id ?? row?._id ?? row
	if (effectiveSelectAllScope.value === 'dataset' && selectAll.value) {
		return !unselectedRowIds.value.has(rowId) && !unselectedRowIds.value.has(row)
	}
	return selectedRowIds.value.has(rowId) || selectedRowIds.value.has(row)
}

const toggleRow = (row: any) => {
	const idKey = (props.dataProvider as any)?.idKey || 'id'
	const rowId = row?.[idKey] ?? row?.id ?? row?._id ?? row

	if (effectiveSelectAllScope.value === 'dataset' && selectAll.value) {
		const isCurrentlyExcluded = unselectedRowIds.value.has(rowId) || unselectedRowIds.value.has(row)
		if (isCurrentlyExcluded) {
			unselectedRows.value = (unselectedRows.value || []).filter((r: any) => {
				const rId = r?.[idKey] ?? r?.id ?? r?._id ?? r
				return rId !== rowId && r !== row
			})
		} else {
			unselectedRows.value = [...(unselectedRows.value || []), row]
		}
		return
	}

	const isSelected = isRowSelected(row)
	if (isSelected) {
		const next = (selectedRows.value || []).filter((r: any) => {
			const rId = r?.[idKey] ?? r?.id ?? r?._id ?? r
			return rId !== rowId && r !== row
		})
		selectedRows.value = next
	} else {
		selectedRows.value = [...(selectedRows.value || []), row]
	}
}

const getCellSlot = (fieldName: string) => {
	const slotName = 'cell-' + fieldName
	return props.cellSlots?.[slotName]
}

const getHeaderSlot = (fieldName: string) => {
	const slotName = 'header-' + fieldName
	return props.headerSlots?.[slotName] || props.cellSlots?.[slotName]
}

const getColumnStyle = (field: string) => {
	const w = props.columnWidths?.[field]
	if (!w) return undefined
	return { width: w, whiteSpace: 'nowrap' as const }
}

const { pageData, rowCount: dpRowCount, filter: dpFilter, sortList: dpSortList, loading: dpLoading, initialLoad: dpInitialLoad, pageSize: dpPageSize, currentPage: dpCurrentPage, stateVersion: dpStateVersion, filterSortVersion: dpFilterSortVersion } = useDataProvider(() => props.dataProvider)
const pageRows = computed(() => pageData.value || [])

const isCellEncrypted = (val: any): boolean => {
	if (!val || typeof val !== 'object') return false
	if (val.__encrypted === true) return true
	const cipher = (props.dataProvider as any)?.cipherProvider
	if (cipher && typeof cipher.isEncrypted === 'function') {
		return cipher.isEncrypted(val)
	}
	return isEncrypted(val)
}

const isLoading = computed(() => {
	return dpLoading.value || dpInitialLoad.value || false
})

// Data source for virtualization: full items array when virtualScroll is true
const datatableItems = computed(() => {
	const _ver = dpStateVersion?.value
	const currentRows = pageRows.value
	const dp = props.dataProvider as any
	if (props.virtualScroll) {
		if (Array.isArray(dp?.rowMap)) return dp.rowMap
		if (Array.isArray(dp?.rowMap?.value)) return dp.rowMap.value
		if (Array.isArray(dp?.allVisibleRows)) return dp.allVisibleRows
		if (Array.isArray(dp?.allVisibleRows?.value)) return dp.allVisibleRows.value
		if (Array.isArray(dp?.allVisibleNodes)) return dp.allVisibleNodes
		if (Array.isArray(dp?.allVisibleNodes?.value)) return dp.allVisibleNodes.value
		if (Array.isArray(dp?.filteredData?.value)) return dp.filteredData.value
		if (Array.isArray(dp?.filteredData)) return dp.filteredData
		if (Array.isArray(dp?.allData?.value)) return dp.allData.value
		if (Array.isArray(dp?.allData)) return dp.allData
		if (Array.isArray(dp?.data)) return dp.data
	}
	return currentRows
})

const {
	visibleItems,
	startIndex,
	endIndex,
	topSpacerHeight,
	bottomSpacerHeight,
	containerRef,
	onScroll,
	scrollToIndex,
	containerCssVars,
	scrollTop
} = useVirtualScroll({
	totalCount: computed(() => {
		const _ver = dpStateVersion?.value
		if (props.virtualScroll) {
			const rc = dpRowCount?.value ?? (props.dataProvider as any)?.rowCount
			const count = isRef(rc) ? rc.value : ((rc as any)?.value ?? rc)
			if (typeof count === 'number' && count >= 0) return count
			if (Array.isArray((props.dataProvider as any)?.rowMap)) return (props.dataProvider as any).rowMap.length
		}
		return pageRows.value.length
	}),
	items: datatableItems,
	itemHeight: computed(() => props.itemHeight || 50),
	containerHeight: computed(() => props.viewportHeight || 500),
	buffer: computed(() => props.buffer ?? 5),
	virtualScroll: computed(() => !!props.virtualScroll),
	onThresholdReach: () => {
		const dp = props.dataProvider as any
		if (typeof dp?.loadMore === 'function') {
			dp.loadMore()
		} else if (typeof dp?.nextPage === 'function' && dp.hasMore) {
			dp.nextPage()
		}
	}
})

const rootStyle = computed(() => {
	const rowHeight = `${props.itemHeight || 50}px`
	if (props.virtualScroll) {
		return {
			...containerCssVars.value,
			'--k-datatable-viewport-height': `${props.viewportHeight || 500}px`,
			'--k-datatable-row-height': rowHeight
		}
	}
	return {
		'--page-size': String(effectivePageSize.value),
		'--k-datatable-row-height': rowHeight
	}
})

const deliveredRowsCache = shallowRef<Map<any, any>>(new Map())
const requestedPages = new Set<number>()

// Track delivered page rows in persistent cache so previously loaded pages stay decrypted
watch(pageRows, (rows) => {
	if (Array.isArray(rows) && rows.length > 0) {
		const idKey = rowIdKey.value
		const nextCache = new Map(deliveredRowsCache.value)
		for (const r of rows) {
			const id = (r as any)?.[idKey] ?? (r as any)?.id
			if (id !== undefined && id !== null) {
				nextCache.set(id, r)
			}
		}
		deliveredRowsCache.value = nextCache
	}
}, { immediate: true, deep: true })

let isFetchingPage = false
const pageQueue: number[] = []

const processPageQueue = async () => {
	if (isFetchingPage || pageQueue.length === 0) return
	const nextPage = pageQueue.shift()!
	const dp = props.dataProvider as any
	if (dp && typeof dp.setCurrentPage === 'function') {
		isFetchingPage = true
		try {
			dp.setCurrentPage(nextPage)
			if (typeof dp.loadPageData === 'function') {
				const res = dp.loadPageData()
				if (res instanceof Promise) await res
			}
		} finally {
			isFetchingPage = false
			if (pageQueue.length > 0) {
				processPageQueue()
			}
		}
	}
}

const queuePage = (page: number) => {
	if (!requestedPages.has(page)) {
		requestedPages.add(page)
		pageQueue.push(page)
		processPageQueue()
	}
}

const ensureVisiblePagesLoaded = () => {
	if (!props.virtualScroll) return
	const ps = dpPageSize?.value ?? props.pageSize ?? (props.dataProvider as any)?.pageSize ?? 10
	if (!ps || ps <= 0) return

	const start = startIndex.value
	const end = endIndex.value
	const startPage = Math.floor(start / ps) + 1
	const endPage = Math.floor(Math.max(0, end - 1) / ps) + 1

	for (let p = startPage; p <= endPage; p++) {
		queuePage(p)
	}
}

watch([startIndex, endIndex], () => {
	ensureVisiblePagesLoaded()
}, { immediate: true })

// Reset cache on filter or sort updates
watch([dpFilter, dpSortList, dpFilterSortVersion], () => {
	deliveredRowsCache.value = new Map()
	requestedPages.clear()
	pageQueue.length = 0
	if (Array.isArray(pageRows.value) && pageRows.value.length > 0) {
		const idKey = rowIdKey.value
		const nextCache = new Map()
		for (const r of pageRows.value) {
			const id = (r as any)?.[idKey] ?? (r as any)?.id
			if (id !== undefined && id !== null) {
				nextCache.set(id, r)
			}
		}
		deliveredRowsCache.value = nextCache
		const curPage = dpCurrentPage?.value ?? (props.dataProvider as any)?.currentPage ?? 1
		requestedPages.add(curPage)
	}
	if (props.virtualScroll) {
		ensureVisiblePagesLoaded()
	}
}, { deep: true })

const displayRows = computed(() => {
	if (props.virtualScroll) {
		const items = visibleItems.value
		const cache = deliveredRowsCache.value
		if (cache.size > 0) {
			const idKey = rowIdKey.value
			return items.map(item => {
				const id = (item as any)?.[idKey] ?? (item as any)?.id
				if (id !== undefined && id !== null && cache.has(id)) {
					return cache.get(id)
				}
				return item
			})
		}
		return items
	}
	return pageRows.value
})

const totalColspan = computed(() => {
	const fieldsCount = (props.visibleFields || (props.dataProvider as any)?.fields || []).length
	const checkCount = props.bulkActions && props.bulkActions.length > 0 ? 1 : 0
	const actionCount = props.rowActions && props.rowActions.length > 0 ? 1 : 0
	return fieldsCount + checkCount + actionCount
})

const focusedIndex = ref<number>(-1)
const theadStickyOffset = 40
const handleKeyDown = (e: KeyboardEvent) => {
	if (!props.virtualScroll) return
	const total = datatableItems.value.length
	if (total === 0) return

	const itemH = props.itemHeight || 50
	const vpH = props.viewportHeight || 500
	const firstInView = Math.floor(scrollTop.value / itemH)
	const lastInView = Math.min(total - 1, Math.floor((scrollTop.value + vpH) / itemH) - 1)

	const ensureVisible = (index: number) => {
		const rowTop = index * itemH
		const rowBottom = rowTop + itemH
		if (rowTop < scrollTop.value) {
			scrollToIndex(index, 'auto', index > 0 ? theadStickyOffset : 0)
		} else if (rowBottom > scrollTop.value + vpH) {
			const targetScroll = Math.max(0, rowBottom - vpH)
			scrollTop.value = targetScroll
			if (containerRef.value) {
				containerRef.value.scrollTop = targetScroll
			}
		}
	}

	if (e.key === 'ArrowDown') {
		e.preventDefault()
		if (focusedIndex.value < firstInView || focusedIndex.value > lastInView) {
			focusedIndex.value = Math.min(total - 1, firstInView)
		} else {
			focusedIndex.value = Math.min(total - 1, focusedIndex.value + 1)
		}
		ensureVisible(focusedIndex.value)
	} else if (e.key === 'ArrowUp') {
		e.preventDefault()
		if (focusedIndex.value < firstInView || focusedIndex.value > lastInView) {
			focusedIndex.value = Math.max(0, lastInView)
		} else {
			focusedIndex.value = Math.max(0, focusedIndex.value - 1)
		}
		ensureVisible(focusedIndex.value)
	} else if (e.key === 'PageDown') {
		e.preventDefault()
		const step = Math.max(1, Math.floor(vpH / itemH))
		if (focusedIndex.value < firstInView || focusedIndex.value > lastInView) {
			focusedIndex.value = Math.min(total - 1, firstInView + step)
		} else {
			focusedIndex.value = Math.min(total - 1, focusedIndex.value + step)
		}
		ensureVisible(focusedIndex.value)
	} else if (e.key === 'PageUp') {
		e.preventDefault()
		const step = Math.max(1, Math.floor(vpH / itemH))
		if (focusedIndex.value < firstInView || focusedIndex.value > lastInView) {
			focusedIndex.value = Math.max(0, lastInView - step)
		} else {
			focusedIndex.value = Math.max(0, focusedIndex.value - step)
		}
		ensureVisible(focusedIndex.value)
	} else if (e.key === 'Home') {
		e.preventDefault()
		focusedIndex.value = 0
		scrollToIndex(0)
	} else if (e.key === 'End') {
		e.preventDefault()
		focusedIndex.value = total - 1
		scrollToIndex(total - 1, 'auto', theadStickyOffset)
	}
}
</script>

<style lang="scss" scoped>
.modern-datatable {
	--page-height: 50px;
	width: 100%;
	display: flex;
	flex-direction: column;
	gap: var(--gap-md);
	font-family: var(--font-family);

	.header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: var(--gap-sm) var(--gap-lg);
		background: var(--table-header-bg);
		border-radius: var(--button-border-radius);
		border: 1px solid var(--table-border-color);

		.selected-count {
			font-weight: var(--font-weight-semibold);
			color: var(--font-color-secondary);
		}
	}

	.k-datatable-wrapper {
		position: relative;
		border-radius: var(--border-radius-lg);
		box-shadow: var(--shadow-md);
		background: var(--background-color);
		overflow-x: auto;
		-webkit-overflow-scrolling: touch;
		border: 1px solid var(--table-border-color);

		.loading-overlay {
			position: absolute;
			top: 0;
			left: 0;
			right: 0;
			bottom: 0;
			background: var(--table-overlay-bg);
			backdrop-filter: blur(2px);
			display: flex;
			justify-content: center;
			align-items: center;
			z-index: 10;
		}
	}

	table {
		width: 100%;
		border-collapse: separate;
		border-spacing: 0;

		thead {
			background: var(--table-header-bg);
			
			th {
				padding: var(--gap-md);
				font-weight: var(--font-weight-semibold);
				text-align: left;
				color: var(--table-header-color);
				font-size: var(--font-size-sm);
				letter-spacing: 0.05em;
				text-transform: uppercase;
				border-bottom: 1px solid var(--table-border-color);
				white-space: nowrap;

				&.check-cell {
					width: 48px;
					text-align: center;
				}

				&.actions-cell {
					width: 1%;
					white-space: nowrap;
					text-align: right;
				}
			}
		}

		tbody {
			tr:not(.k-virtual-spacer):not(.empty-row) {
				height: var(--k-datatable-row-height, 50px);
				max-height: var(--k-datatable-row-height, 50px);
				box-sizing: border-box;
				transition: background-color var(--transition-fast);

				&:hover {
					background-color: var(--table-row-hover-bg);
				}

				&.selected {
					background-color: var(--table-row-selected-bg, rgba(var(--color-primary-rgb, 59, 130, 246), 0.08));
				}

				&.active-focus {
					outline: 2px solid var(--color-primary, #3b82f6);
					outline-offset: -2px;
				}

				td {
					height: var(--k-datatable-row-height, 50px);
					max-height: var(--k-datatable-row-height, 50px);
					box-sizing: border-box;
					padding: 0 var(--gap-md);
					border-bottom: 1px solid var(--table-border-color);
					color: var(--table-row-text-color);
					font-size: var(--font-size-md);
					white-space: nowrap;
					vertical-align: middle;

					.cell-skeleton {
						display: inline-block;
						width: 65%;
						min-width: 48px;
						height: 1em;
						border-radius: var(--border-radius-sm, 4px);
						background: linear-gradient(
							90deg,
							var(--color-bg-subtle, rgba(0, 0, 0, 0.06)) 25%,
							var(--color-bg-muted, rgba(0, 0, 0, 0.12)) 50%,
							var(--color-bg-subtle, rgba(0, 0, 0, 0.06)) 75%
						);
						background-size: 200% 100%;
						animation: k-skeleton-pulse 1.5s ease-in-out infinite;
						vertical-align: middle;
					}

					&.check-cell {
						text-align: center;
					}

					&.actions-cell {
						text-align: right;

						.action-buttons {
							display: inline-flex;
							gap: var(--gap-xs);
							justify-content: flex-end;
						}
					}

					&.empty-state {
						height: auto;
						max-height: none;
						text-align: center;
						padding: var(--gap-xl);
						color: var(--font-color-secondary);
						white-space: normal;
					}
				}

				&:last-child td {
					border-bottom: none;
				}
			}

			tr.empty-row {
				td.empty-state {
					text-align: center;
					padding: var(--gap-xl);
					color: var(--font-color-secondary);
					white-space: normal;
				}
			}
		}
	}

	.footer {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		gap: var(--gap-md);
		margin-top: var(--gap-sm);

		@media (max-width: 768px) {
			flex-direction: column;
			align-items: stretch;
			gap: var(--gap-sm);

			.pagination {
				width: 100%;
			}
		}
	}

	&.is-virtual-scroll {
		.k-datatable-wrapper {
			overflow-x: auto;
			overflow-y: auto;
			max-height: var(--k-datatable-viewport-height, 500px);
			outline: none;
		}

		table thead {
			position: sticky;
			top: 0;
			z-index: 2;
			background: var(--table-header-bg, #ffffff);

			th {
				background: var(--table-header-bg, #ffffff);
			}
		}

		tr.k-virtual-spacer {
			height: var(--spacer-height, 0px);
			border: none;
			padding: 0;
			margin: 0;
			background: transparent !important;

			td {
				height: var(--spacer-height, 0px);
				border: none;
				padding: 0;
				margin: 0;
				background: transparent !important;
			}
		}
	}

	@keyframes k-skeleton-pulse {
		0% {
			background-position: 200% 0;
		}
		100% {
			background-position: -200% 0;
		}
	}
}
</style>
