<template lang="pug">
.k-data-iterator(
	role="region" 
	:aria-label="t('Data Iterator')"
	:class="{ 'is-virtual-scroll': props.virtualScroll, 'is-grid': isGridLayout, 'is-list': !isGridLayout }"
	:style="rootCssVars"
)
	KLoader(:loading="isLoading" overlay)
	.k-data-iterator-toolbar(
		v-if="props.showLayoutToggle"
		role="group"
		:aria-label="t('Layout view')"
	)
		KButton.k-data-iterator-layout-btn(
			size="small"
			:type="!isGridLayout ? 'primary' : 'light'"
			:aria-label="t('List view')"
			:aria-pressed="!isGridLayout"
			@click="setLayout('list')"
		) {{ t('List') }}
		KButton.k-data-iterator-layout-btn(
			size="small"
			:type="isGridLayout ? 'primary' : 'light'"
			:aria-label="t('Grid view')"
			:aria-pressed="isGridLayout"
			@click="setLayout('grid')"
		) {{ t('Grid') }}
	KGrid(v-if="hasData" direction="column" align="stretch")
		//- Virtual scrolling mode
		.k-data-iterator-virtual-container(
			v-if="props.virtualScroll"
			ref="containerRef"
			tabindex="0"
			role="feed"
			aria-busy="false"
			:style="{ ...containerCssVars, '--k-data-iterator-gap': (props.gap ?? 10) + 'px' }"
			@scroll.passive="onScroll"
			@keydown.down.prevent="onKeyDownDown"
			@keydown.up.prevent="onKeyDownUp"
		)
			.k-virtual-spacer.is-top(aria-hidden="true")
			.k-data-iterator-items(:class="{ 'is-grid': isGridLayout, 'is-list': !isGridLayout }")
				.k-data-iterator-item.k-data-item(
					v-for="(row, index) in displayRows" 
					:key="getRowKey(row, startIndex + index)"
					:data-index="startIndex + index"
					:class="{ 'is-error': Boolean(row?.__error) }"
					:style="getRowStyle(row, startIndex + index)"
				)
					template(v-if="row?.__error")
						component(v-if="errorSlot" :is="errorSlot" :error="row.error ?? error" :row="row" :retry="retry")
						slot(v-else name="error" :error="row.error ?? error" :row="row" :retry="retry")
							.k-virtual-error-state(role="alert")
								KIcon(iconname="warning" :width="16" :height="16")
								span.k-virtual-error-message {{ formatVirtualErrorMessage(row.error ?? error, t('Failed to load data')) }}
								KButton(size="small" type="light" @click="retry") {{ t('Retry') }}
					template(v-else)
						slot(name="row" :row="row" :index="startIndex + index" :rowActions="props.rowActions")
							slot(:row="row" :index="startIndex + index" :rowActions="props.rowActions")
			.k-virtual-spacer.is-bottom(aria-hidden="true")

		//- Traditional paginated mode
		.k-data-iterator-items(v-else :class="{ 'is-grid': isGridLayout, 'is-list': !isGridLayout }")
			.k-data-iterator-item.k-data-item(v-for="(row, index) in pageRows" :key="getRowKey(row, index)")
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
				:idKey="rowIdKey"
				:datasetRows="inMemoryDatasetRows"
			)
			KPagination(v-if="!props.virtualScroll" :dataProvider="props.dataProvider" :urlPageParam="props.urlPageParam" @update:currentPage="emit('update:currentPage', $event)" @update:pageSize="emit('update:pageSize', $event)")
	.k-data-iterator-error(v-if="!isLoading && !hasData && error" role="alert")
		component(v-if="errorSlot" :is="errorSlot" :error="error" :retry="retry")
		slot(v-else name="error" :error="error" :retry="retry")
			.k-virtual-error-state
				KIcon(iconname="warning" :width="16" :height="16")
				span.k-virtual-error-message {{ formatVirtualErrorMessage(error, t('Failed to load data')) }}
				KButton(size="small" type="light" @click="retry") {{ t('Retry') }}
	span.no-record(v-if="showNoRecord") {{ t('No record') }}
</template>

<script setup lang="ts">
import { computed, ref, watch, type Component, type Slot } from 'vue'
import type { ADataProvider, IKDatatableAction, IDataFilter, TDataRow } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useVirtualDataset, formatVirtualErrorMessage } from '#toolkit/composables/useVirtualDataset'
import { normalizeIteratorColumns, type KDataIteratorLayout } from '#toolkit/components/KDatatable/KDataIterator.logic'

const { t } = useKatluxI18n()

const props = withDefaults(defineProps<{
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: Array<IKDatatableAction>
	bulkActions?: Array<IKDatatableAction>
	selectedRows?: TDataRow[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: TDataRow[]
	filter?: IDataFilter | null
	loading?: boolean
	search?: string
	pageSize?: number
	currentPage?: number
	slots?: Record<string, Slot | Component | undefined>
	virtualScroll?: boolean
	itemHeight?: number | ((row: TDataRow, index: number) => number)
	gap?: number
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
	layout?: KDataIteratorLayout
	columns?: number | string
	showLayoutToggle?: boolean
}>(), {
	selectedRows: () => [],
	selectAll: false,
	selectAllScope: undefined,
	unselectedRows: () => [],
	filter: undefined,
	virtualScroll: false,
	itemHeight: 60,
	gap: 10,
	viewportHeight: 500,
	buffer: 5,
	urlPageParam: undefined,
	layout: 'list',
	columns: 3,
	showLayoutToggle: false
})

const emit = defineEmits<{
	(e: 'update:currentPage' | 'update:pageSize' | 'update:columns', value: number): void
	(e: 'update:search', value: string): void
	(e: 'update:selectedRows' | 'update:unselectedRows', value: TDataRow[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:filter', value: IDataFilter | null): void
	(e: 'update:layout', value: KDataIteratorLayout): void
}>()

const internalLayout = ref<KDataIteratorLayout>(props.layout === 'grid' ? 'grid' : 'list')

watch(() => props.layout, (val) => {
	if (val === 'grid' || val === 'list') {
		internalLayout.value = val
	}
})

const setLayout = (next: KDataIteratorLayout) => {
	const normalized: KDataIteratorLayout = next === 'grid' ? 'grid' : 'list'
	internalLayout.value = normalized
	emit('update:layout', normalized)
}

const isGridLayout = computed(() => internalLayout.value === 'grid')
const normalizedColumns = computed(() => normalizeIteratorColumns(props.columns, 3))
const rootCssVars = computed(() => ({
	'--k-data-iterator-gap': (props.gap ?? 10) + 'px',
	'--k-data-iterator-columns': String(normalizedColumns.value)
}))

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

const selectAllScope = computed({
	get: () => props.selectAllScope,
	set: (val) => {
		if (val) emit('update:selectAllScope', val)
	}
})

// Pitch height includes gap between items
const effectivePitchHeight = computed(() => {
	const gap = props.gap ?? 10
	if (typeof props.itemHeight === 'function') {
		const fn = props.itemHeight
		return (item: TDataRow, index: number) => fn(item, index) + gap
	}
	const base = typeof props.itemHeight === 'number' && props.itemHeight > 0 ? props.itemHeight : 60
	return base + gap
})

const {
	datasetItems: iteratorItems,
	inMemoryDatasetRows,
	displayRows,
	startIndex,
	containerRef,
	onScroll,
	containerCssVars,
	pageRows,
	dpRowCount,
	dpLoading,
	dpInitialLoad,
	error,
	retry,
	activeFilter,
	rowIdKey,
	getRowKey
} = useVirtualDataset({
	dataProvider: () => props.dataProvider,
	virtualScroll: computed(() => props.virtualScroll),
	itemHeight: effectivePitchHeight,
	viewportHeight: computed(() => props.viewportHeight || 500),
	buffer: computed(() => props.buffer ?? 5),
	columns: computed(() => (isGridLayout.value ? normalizedColumns.value : 1)),
	selectedRows,
	selectAll,
	unselectedRows,
	selectAllScope
})

const errorSlot = computed(() => props.slots?.error)

const onKeyDownDown = () => {
	if (containerRef.value) {
		const gap = props.gap ?? 10
		const step = typeof props.itemHeight === 'number' ? props.itemHeight + gap : 60 + gap
		containerRef.value.scrollTop += step
	}
}

const onKeyDownUp = () => {
	if (containerRef.value) {
		const gap = props.gap ?? 10
		const step = typeof props.itemHeight === 'number' ? props.itemHeight + gap : 60 + gap
		containerRef.value.scrollTop = Math.max(0, containerRef.value.scrollTop - step)
	}
}

const isLoading = computed(() => props.loading || dpLoading.value || dpInitialLoad.value || false)
const hasData = computed(() => (props.virtualScroll ? (displayRows.value.length > 0 || iteratorItems.value.length > 0) : pageRows.value.length > 0))
const showNoRecord = computed(() => !isLoading.value && !hasData.value && !error.value)

const getRowStyle = (row: TDataRow, index: number): Record<string, string> | undefined => {
	if (typeof props.itemHeight !== 'function') return undefined
	return { height: `${props.itemHeight(row, index)}px` }
}


</script>

<style lang="scss" scoped>
.k-data-iterator {
	position: relative;
	width: 100%;

	.k-data-iterator-toolbar {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		gap: var(--gap-sm, 0.5rem);
		margin-bottom: var(--k-data-iterator-gap, var(--component-gap, var(--grid-gap, 10px)));
	}

	.k-data-iterator-items {
		width: 100%;

		&.is-list {
			display: flex;
			flex-direction: column;
			gap: var(--k-data-iterator-gap, var(--component-gap, var(--grid-gap, 10px)));
		}

		&.is-grid {
			display: grid;
			grid-template-columns: repeat(var(--k-data-iterator-columns, 3), minmax(0, 1fr));
			gap: var(--k-data-iterator-gap, var(--component-gap, var(--grid-gap, 10px)));
			align-items: stretch;

			@media (max-width: 768px) {
				grid-template-columns: repeat(2, minmax(0, 1fr));
			}

			@media (max-width: 480px) {
				grid-template-columns: minmax(0, 1fr);
			}
		}
	}

	.no-record {
		display: block;
		padding: 1rem;
		text-align: center;
		color: var(--font-color-secondary, #6b7280);
	}

	.k-data-iterator-error,
	.k-data-iterator-item.is-error {
		.k-virtual-error-state {
			display: flex;
			align-items: center;
			justify-content: center;
			gap: var(--gap-sm, 8px);
			padding: var(--gap-sm, 8px) var(--gap-md, 16px);
			border-radius: var(--border-radius-md, 8px);
			border: 1px solid var(--error-color, #ef4444);
			background-color: var(--error-color-light, #fef2f2);
			color: var(--error-color, #ef4444);
			flex-wrap: wrap;
		}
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

		.k-data-iterator-items.is-list {
			gap: 0;

			.k-data-iterator-item {
				margin-bottom: var(--k-data-iterator-gap, var(--component-gap, var(--grid-gap, 10px)));
			}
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
