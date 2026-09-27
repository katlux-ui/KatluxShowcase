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
			)
			KPagination(v-if="!props.virtualScroll" :dataProvider="props.dataProvider")
	span.no-record(v-if="showNoRecord") {{ t('No record') }}
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ADataProvider } from '@katlux/providers'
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
	selectedRows: any[]
	selectAll: boolean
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
}>(), {
	virtualScroll: false,
	itemHeight: 60,
	viewportHeight: 500,
	buffer: 5,
	gap: 10
})

const emit = defineEmits<{
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
}>()

const selectedRows = computed({
	get: () => props.selectedRows,
	set: (val) => emit('update:selectedRows', val)
})

const selectAll = computed({
	get: () => props.selectAll,
	set: (val) => emit('update:selectAll', val)
})

const { pageData, virtualRows, loading: dpLoading, initialLoad: dpInitialLoad } = useDataProvider(props.dataProvider)
const pageRows = computed(() => pageData.value || [])

// Virtual scroll data source
const iteratorItems = computed(() => {
	const currentRows = pageRows.value
	const dp = props.dataProvider as any
	if (props.virtualScroll) {
		if (Array.isArray(dp?.rowMap)) return dp.rowMap
		if (Array.isArray(dp?.rowMap?.value)) return dp.rowMap.value
		if (Array.isArray(virtualRows?.value) && virtualRows.value.length > 0) return virtualRows.value
		if (Array.isArray(dp?.allVisibleRows)) return dp.allVisibleRows
		if (Array.isArray(dp?.allVisibleRows?.value)) return dp.allVisibleRows.value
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

const displayRows = computed(() => {
	if (props.virtualScroll) {
		return visibleItems.value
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
