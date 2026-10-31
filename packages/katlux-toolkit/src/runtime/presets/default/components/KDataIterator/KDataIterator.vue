<template lang="pug">
.k-data-iterator(
	role="region" 
	:aria-label="t('Data Iterator')"
	:class="{ 'is-virtual-scroll': props.virtualScroll }"
)
	KLoader(:loading="isLoading" overlay)
	KGrid(v-if="hasData" direction="column" gap="10px" align="stretch")
		//- Virtual scrolling mode
		.k-data-iterator-virtual-container(
			v-if="props.virtualScroll"
			ref="containerRef"
			tabindex="0"
			role="feed"
			aria-busy="false"
			:style="containerCssVars"
			@scroll.passive="onScroll"
			@keydown.down.prevent="onKeyDownDown"
			@keydown.up.prevent="onKeyDownUp"
		)
			.k-virtual-spacer.is-top(aria-hidden="true")
			.k-data-iterator-item(
				v-for="(row, index) in displayRows" 
				:key="getRowKey(row, startIndex + index)"
				:data-index="startIndex + index"
			)
				slot(name="row" :row="row" :index="startIndex + index" :rowActions="props.rowActions")
					slot(:row="row" :index="startIndex + index" :rowActions="props.rowActions")
			.k-virtual-spacer.is-bottom(aria-hidden="true")

		//- Traditional paginated mode
		KGrid(v-else direction="column" gap="10px" align="stretch")
			.k-data-iterator-item(v-for="(row, index) in pageRows" :key="getRowKey(row, index)")
				slot(name="row" :row="row" :index="index" :rowActions="props.rowActions")
					slot(:row="row" :index="index" :rowActions="props.rowActions")
		
		.footer
			KBulkActions(
				v-if="props.bulkActions && props.bulkActions.length > 0" 
				:bulkActions="props.bulkActions" 
				:selectedRows="selectedRows" 
				:selectAll="selectAll"
				:unselectedRows="unselectedRows"
				:totalCount="dpRowCount"
				:filter="activeFilter"
			)
			KPagination(v-if="!props.virtualScroll" :dataProvider="props.dataProvider" :urlPageParam="props.urlPageParam")
	span.no-record(v-if="showNoRecord") {{ t('No record') }}
</template>

<script setup lang="ts">
import { computed, watch, shallowRef, isRef } from 'vue'
import { ADataProvider } from '@katlux/providers'
import type { IKDatatableAction, IDataFilter } from '@katlux/providers'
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
	filter?: IDataFilter | null
	loading?: boolean
	search?: string
	itemsPerPage?: number
	page?: number
	slots?: any
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
	gap?: number
	urlPageParam?: string
}>(), {
	selectedRows: () => [],
	selectAll: false,
	selectAllScope: undefined,
	unselectedRows: () => [],
	filter: undefined,
	virtualScroll: false,
	itemHeight: 60,
	viewportHeight: 500,
	buffer: 5,
	gap: 10,
	urlPageParam: undefined
})

const emit = defineEmits<{
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:unselectedRows', value: any[]): void
	(e: 'update:filter', value: IDataFilter | null): void
}>()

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

const rowIdKey = computed(() => (props.dataProvider as any)?.idKey || 'id')

const { pageData, rowCount: dpRowCount, filter: dpFilter, sortList: dpSortList, loading: dpLoading, initialLoad: dpInitialLoad, stateVersion: dpStateVersion, filterSortVersion: dpFilterSortVersion, currentPage: dpCurrentPage, pageSize: dpPageSize } = useDataProvider(() => props.dataProvider)
const pageRows = computed(() => pageData.value || [])
const activeFilter = computed(() => dpFilter.value || (props.dataProvider as any)?.filter)

// Virtual scroll data source
const iteratorItems = computed(() => {
	const _ver = dpStateVersion?.value
	const currentRows = pageRows.value
	const dp = props.dataProvider as any
	if (props.virtualScroll) {
		if (Array.isArray(dp?.rowMap)) return dp.rowMap
		if (Array.isArray(dp?.rowMap?.value)) return dp.rowMap.value
		if (Array.isArray(dp?.allVisibleRows)) return dp.allVisibleRows
		if (Array.isArray(dp?.allVisibleRows?.value)) return dp.allVisibleRows.value
		if (Array.isArray(dp?.filteredData?.value)) return dp.filteredData.value
		if (Array.isArray(dp?.filteredData)) return dp.filteredData
		if (Array.isArray(dp?.allData?.value)) return dp.allData.value
		if (Array.isArray(dp?.allData)) return dp.allData
		if (Array.isArray(dp?.data)) return dp.data
	}
	return currentRows
})

// Pitch height includes gap between items
const effectivePitchHeight = computed(() => (props.itemHeight || 60) + (props.gap ?? 10))

const {
	visibleItems,
	startIndex,
	endIndex,
	topSpacerHeight,
	bottomSpacerHeight,
	containerRef,
	onScroll,
	scrollToIndex,
	containerCssVars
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
	items: iteratorItems,
	itemHeight: effectivePitchHeight,
	containerHeight: props.viewportHeight || 500,
	buffer: props.buffer ?? 5,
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
	const ps = dpPageSize?.value ?? (props.dataProvider as any)?.pageSize ?? 10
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

const onKeyDownDown = () => {
	if (containerRef.value) {
		containerRef.value.scrollTop += effectivePitchHeight.value
	}
}

const onKeyDownUp = () => {
	if (containerRef.value) {
		containerRef.value.scrollTop = Math.max(0, containerRef.value.scrollTop - effectivePitchHeight.value)
	}
}

const isLoading = computed(() => props.loading || dpLoading.value || dpInitialLoad.value || false)
const hasData = computed(() => (props.virtualScroll ? iteratorItems.value.length > 0 : pageRows.value.length > 0))
const showNoRecord = computed(() => !isLoading.value && !hasData.value)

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
	return index
}
</script>

<style lang="scss" scoped>
.k-data-iterator {
	position: relative;
	width: 100%;

	.no-record {
		display: block;
		padding: 1rem;
		text-align: center;
		color: var(--font-color-secondary, #6b7280);
	}

	.k-data-iterator-virtual-container {
		overflow-y: auto;
		max-height: var(--virtual-container-height, 500px);
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 0;

		&:focus-visible {
			outline: 2px solid var(--primary-color, #3b82f6);
			outline-offset: -2px;
		}

		.k-data-iterator-item {
			margin-bottom: 10px;
		}

		.k-virtual-spacer {
			width: 100%;
			flex-shrink: 0;

			&.is-top {
				height: var(--virtual-spacer-top, 0px);
			}

			&.is-bottom {
				height: var(--virtual-spacer-bottom, 0px);
			}
		}
	}
}
</style>
