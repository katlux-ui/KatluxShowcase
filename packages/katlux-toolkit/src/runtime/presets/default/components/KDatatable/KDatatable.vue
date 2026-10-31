<template lang="pug">
.k-datatable(
	:class="{ 'is-virtual-scroll': props.virtualScroll }"
	:style="props.virtualScroll ? { ...containerCssVars, '--k-datatable-viewport-height': (props.viewportHeight || 500) + 'px' } : { '--page-size': effectivePageSize }"
	role="region"
	:aria-label="t('Data Table')"
)
	KGrid(:flex-child="true" align="stretch" direction="column")
		.datatable-container(
			ref="containerRef"
			@scroll="props.virtualScroll ? onScroll($event) : undefined"
			@keydown="handleKeyDown"
			:tabindex="props.virtualScroll ? 0 : undefined"
		)
			KLoader(:loading="isLoading" overlay)
			table(role="grid" :aria-busy="isLoading")
				thead
					tr
						th.check(v-if="props.bulkActions && props.bulkActions.length > 0")
							KCheckbox(
								:model-value="isAllSelected"
								:indeterminate="isIndeterminate"
								@update:model-value="handleSelectAll"
							)
						th(
							v-for="field in visibleFields || props.dataProvider.fields"
							:key="field"
							:data-field="field"
							:style="getColumnStyle(field)"
						)
							component(v-if="getHeaderSlot(field)" :is="getHeaderSlot(field)" :field="field")
							span(v-else) {{ columnHeaders?.[field] ?? field }}
						th(v-if="props.rowActions && props.rowActions.length > 0")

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
						:class="{ 'selected': isRowSelected(row), 'active-focus': focusedIndex === (props.virtualScroll ? startIndex + index : index), 'alt-row': (props.virtualScroll ? (startIndex + index) % 2 === 1 : index % 2 === 1) }"
					)
						td.check(v-if="props.bulkActions && props.bulkActions.length > 0")
							KCheckbox(:model-value="isRowSelected(row)" @update:model-value="toggleRow(row)" :idKey="rowIdKey")
						td(
							v-for="visibleField in visibleFields || props.dataProvider.fields"
							:key="visibleField"
							:data-field="visibleField"
							:style="getColumnStyle(visibleField)"
						)
							span.cell-skeleton(v-if="row?.__encrypted || isCellEncrypted(row?.[visibleField])" aria-hidden="true")
							component(v-else-if="getCellSlot(visibleField)" :is="getCellSlot(visibleField)" :row="row" :field="visibleField" :value="row[visibleField]")
							span(v-else) {{ row[visibleField] }}
						td.rowAction(v-if="props.rowActions && props.rowActions.length > 0") 
							template(v-for="rowAction in props.rowActions" :key="rowAction.label")
								KTooltip(
									v-if="!rowAction.visible || rowAction.visible(row)"
									:text="rowAction.label"
									:disabled="!(rowAction.iconOnly || !!rowAction.icon)"
								)
									KButton(
										size="small" 
										:type="rowAction.type || 'default'"
										:iconOnly="rowAction.iconOnly || !!rowAction.icon"
										:aria-label="rowAction.label"
										@click="rowAction.action(row)"
									)
										template(#icon v-if="rowAction.icon")
											KIcon(:iconname="rowAction.icon" :width="16" :height="16")
										template(#default v-if="!rowAction.iconOnly && !rowAction.icon") {{rowAction.label}} 
					tr.k-virtual-spacer.is-bottom(
						v-if="props.virtualScroll && bottomSpacerHeight > 0"
						:style="{ '--spacer-height': bottomSpacerHeight + 'px' }"
						role="presentation"
					)
						td(:colspan="totalColspan")
		.footer(v-if="!props.virtualScroll")
			KBulkActions.bulk-actions(v-if="props.bulkActions && props.bulkActions.length > 0" :bulkActions="props.bulkActions" :selectedRows="selectedRows" :selectAll="selectAll" :unselectedRows="unselectedRows" :totalCount="dpRowCount" :filter="activeFilter")
			KPagination.pagination(:dataProvider="props.dataProvider" :urlPageParam="props.urlPageParam" @update:currentPage="emit('update:currentPage', $event)" @update:pageSize="emit('update:pageSize', $event)")
		.footer.virtual-footer(v-else-if="props.bulkActions && props.bulkActions.length > 0")
			KBulkActions.bulk-actions(:bulkActions="props.bulkActions" :selectedRows="selectedRows" :selectAll="selectAll" :unselectedRows="unselectedRows" :totalCount="dpRowCount" :filter="activeFilter")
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
	virtualScroll: false,
	itemHeight: 40,
	viewportHeight: 500,
	buffer: 5,
	emptyStateText: 'no result',
	emptyFilterStateText: 'no result found for filter',
	urlPageParam: undefined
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
	get: () => props.selectedRows,
	set: (val) => emit('update:selectedRows', val)
})

const selectAll = computed({
	get: () => props.selectAll,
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

const rowIdKey = computed(() => (props.dataProvider as any)?.idKey || 'id')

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

const isRowSelected = (row: any) => {
	const idKey = (props.dataProvider as any)?.idKey || 'id'
	const rowId = row?.[idKey] ?? row?.id ?? row?._id ?? row
	if (effectiveSelectAllScope.value === 'dataset' && selectAll.value) {
		return !unselectedRowIds.value.has(rowId) && !unselectedRowIds.value.has(row)
	}
	return selectedRowIds.value.has(rowId) || selectedRowIds.value.has(row)
}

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
	const style: Record<string, string> = { width: w, whiteSpace: 'nowrap' }
	if (w !== '1%' && !w.endsWith('%')) {
		style.minWidth = w
	}
	return style
}

const { pageData, rowCount: dpRowCount, filter: dpFilter, sortList: dpSortList, loading: dpLoading, initialLoad: dpInitialLoad, stateVersion: dpStateVersion, filterSortVersion: dpFilterSortVersion, pageSize: dpPageSize, currentPage: dpCurrentPage } = useDataProvider(() => props.dataProvider)
const pageRows = computed(() => pageData.value || [])
const activeFilter = computed(() => dpFilter.value || (props.dataProvider as any)?.filter || (props as any)?.filter)

const isCellEncrypted = (val: any): boolean => {
	if (!val || typeof val !== 'object') return false
	if (val.__encrypted === true) return true
	const cipher = (props.dataProvider as any)?.cipherProvider
	if (cipher && typeof cipher.isEncrypted === 'function') {
		return cipher.isEncrypted(val)
	}
	return isEncrypted(val)
}

const effectivePageSize = computed(() => {
	const ps = props.pageSize ?? dpPageSize?.value ?? props.dataProvider?.pageSize
	return isRef(ps) ? ps.value : ((ps as any)?.value ?? ps ?? 10)
})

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
	itemHeight: computed(() => props.itemHeight || 40),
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
	const ps = effectivePageSize.value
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

	const itemH = props.itemHeight || 40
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
.k-datatable {
	--page-height: 40px;
	width: 100%;
	.datatable-container {
		min-height: calc(var(--page-height) * (var(--page-size) + 1));
		position: relative; // Ensure loader overlay is contained
		overflow-x: auto;
		-webkit-overflow-scrolling: touch;
		width: 100%;
	}
	table {
		width: 100%;
		min-width: 100%;
		border-collapse: collapse;
		border: 1px solid var(--table-border-color, #e2e8f0);
		thead {
			tr {
				background-color: var(--table-header-bg, #f8fafc);
				height: var(--page-height);
				th {
					color: var(--table-header-color, #334155);
					border-bottom: 1px solid var(--table-border-color, #e2e8f0);
					border-left: 1px solid var(--table-border-color, #e2e8f0);
					padding: 6px 8px;
					white-space: nowrap;
					&:first-child {
						border-left: none;
					}
				}
			}
		}
		tbody {
			tr {
				height: var(--virtual-item-height, 40px);
				background-color: var(--table-row-bg, #ffffff);
				color: var(--table-row-text-color, #1e293b);
				&.alt-row {
					background-color: var(--table-row-alt-bg, #f8fafc);
				}
				&:hover {
					background-color: var(--table-row-hover-bg, #f1f5f9);
				}
				&.active-focus {
					outline: 2px solid var(--color-primary, #3b82f6);
					outline-offset: -2px;
				}
				td {
					padding: 6px 8px;
					border-bottom: 1px solid var(--table-border-color, #e2e8f0);
					border-left: 1px solid var(--table-border-color, #e2e8f0);
					white-space: nowrap;
					&:first-child {
						border-left: none;
					}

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
				}
				td.empty-state {
					text-align: center;
					padding: 20px;
					color: var(--font-color-secondary, #64748b);
					white-space: normal;
				}
			}
		}
	}
	.check {
		width: 30px;
	}
	.rowAction {
		width: 1%;
		white-space: nowrap;
		
		& > * {
			display: inline-block;
			margin-right: 10px;
			vertical-align: middle;
		}
		
		& > *:last-child {
			margin-right: 0;
		}
	}
	.footer {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--spacing-md, 1rem);
		margin-top: var(--spacing-sm, 0.5rem);

		.pagination {
			flex: 1;
		}

		@media (max-width: 768px) {
			flex-direction: column;
			align-items: stretch;
			gap: var(--spacing-sm, 0.75rem);

			.bulk-actions {
				width: 100%;
			}

			.pagination {
				width: 100%;
			}
		}
	}

	&.is-virtual-scroll {
		.datatable-container {
			overflow-x: auto;
			overflow-y: auto;
			max-height: var(--k-datatable-viewport-height, 500px);
			min-height: 0;
			position: relative;
			outline: none;
		}
		table thead {
			position: sticky;
			top: 0;
			z-index: 2;
			background-color: var(--table-header-bg, #f8fafc);
			tr {
				background-color: var(--table-header-bg, #f8fafc);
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
