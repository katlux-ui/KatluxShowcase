<template lang="pug">
.k-data-iterator(
	role="region" 
	:aria-label="t('Data Iterator')"
	:class="{ 'is-virtual-scroll': props.virtualScroll, 'is-grid': isGridLayout, 'is-list': !isGridLayout }"
	:style="rootCssVars"
)
	KLoader(:loading="resolvedLoading" overlay)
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
			@click="onUpdateLayout('list')"
		) {{ t('List') }}
		KButton.k-data-iterator-layout-btn(
			size="small"
			:type="isGridLayout ? 'primary' : 'light'"
			:aria-label="t('Grid view')"
			:aria-pressed="isGridLayout"
			@click="onUpdateLayout('grid')"
		) {{ t('Grid') }}
	KGrid(v-if="hasData" direction="column" align="stretch")
		//- Virtual scrolling mode
		.k-data-iterator-virtual-container(
			v-if="props.virtualScroll"
			:ref="props.bindContainerRef"
			tabindex="0"
			role="feed"
			aria-busy="false"
			:style="{ ...props.containerCssVars, '--k-data-iterator-gap': (props.gap ?? 10) + 'px' }"
			@scroll.passive="props.onScroll"
			@keydown.down.prevent="props.onKeyDownDown"
			@keydown.up.prevent="props.onKeyDownUp"
		)
			.k-virtual-spacer.is-top(aria-hidden="true")
			.k-data-iterator-items(:class="{ 'is-grid': isGridLayout, 'is-list': !isGridLayout }")
				.k-data-iterator-item.k-data-item(
					v-for="(row, index) in props.displayRows"
					:key="props.getRowKey(row, props.startIndex + index)"
					:data-index="props.startIndex + index"
					:class="{ 'is-error': Boolean(row?.__error) }"
					:style="getRowStyle(row, props.startIndex + index)"
				)
					template(v-if="row?.__error")
						component(v-if="errorSlot" :is="errorSlot" :error="row.error ?? props.error" :row="row" :retry="props.retry")
						slot(v-else name="error" :error="row.error ?? props.error" :row="row" :retry="props.retry")
							.k-virtual-error-state(:role="(index === 0 || !props.displayRows[index - 1]?.__error) ? 'alert' : undefined")
								KIcon(iconname="warning" :width="16" :height="16")
								span.k-virtual-error-message {{ formatVirtualErrorMessage(row.error ?? props.error, t('Failed to load data')) }}
								KButton(size="small" type="light" @click="props.retry") {{ t('Retry') }}
					template(v-else)
						slot(name="row" :row="row" :index="props.startIndex + index" :rowActions="props.rowActions")
							slot(:row="row" :index="props.startIndex + index" :rowActions="props.rowActions")
			.k-virtual-spacer.is-bottom(aria-hidden="true")

		//- Traditional paginated mode
		.k-data-iterator-items(v-else :class="{ 'is-grid': isGridLayout, 'is-list': !isGridLayout }")
			.k-data-iterator-item.k-data-item(v-for="(row, index) in props.pageRows" :key="props.getRowKey(row, index)")
				slot(name="row" :row="row" :index="index" :rowActions="props.rowActions")
					slot(:row="row" :index="index" :rowActions="props.rowActions")
		
		.footer
			KBulkActions(
				v-if="props.bulkActions && props.bulkActions.length > 0"
				:bulkActions="props.bulkActions"
				:selectedRows="props.selectedRows"
				:selectAll="props.selectAll"
				:unselectedRows="props.unselectedRows"
				:totalCount="props.dpRowCount"
				:filter="props.activeFilter"
				:idKey="props.rowIdKey"
				:datasetRows="props.inMemoryDatasetRows"
			)
			KPagination(
				v-if="!props.virtualScroll"
				:currentPage="props.currentPage"
				:pageSize="props.effectivePageSize"
				:totalItems="props.dpRowCount"
				:rowCountMeta="props.dpRowCountMeta"
				:urlPageParam="props.urlPageParam"
				@update:currentPage="onUpdateCurrentPage"
				@update:pageSize="onUpdatePageSize"
				@load-more="onLoadMore"
			)
	.k-data-iterator-error(v-if="!resolvedLoading && !hasData && props.error" role="alert")
		component(v-if="errorSlot" :is="errorSlot" :error="props.error" :retry="props.retry")
		slot(v-else name="error" :error="props.error" :retry="props.retry")
			.k-virtual-error-state
				KIcon(iconname="warning" :width="16" :height="16")
				span.k-virtual-error-message {{ formatVirtualErrorMessage(props.error, t('Failed to load data')) }}
				KButton(size="small" type="light" @click="props.retry") {{ t('Retry') }}
	.k-refill-capped-state(v-if="showNoRecord && props.dpRowCountMeta?.refillCapped && props.dpRowCountMeta?.hasMore")
		span.k-refill-capped-message {{ t('More results may be available') }}
		KButton(size="small" type="light" :aria-label="t('Continue loading more results')" @click="onLoadMore") {{ t('Continue loading') }}
	span.no-record(v-else-if="showNoRecord") {{ t('No record') }}
</template>

<script setup lang="ts">
import { computed, useSlots } from 'vue'
import type { ADataProvider, IKDatatableAction, IRowCountMeta, TDataRow } from '@katlux/providers'
import type { KDatatablePresetFilter, KDatatableSlot } from '@katlux/toolkit/types'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { formatVirtualErrorMessage } from '#toolkit/composables/useVirtualDataset'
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
	filter?: KDatatablePresetFilter | null
	loading?: boolean
	isLoading?: boolean
	search?: string
	pageSize?: number
	effectivePageSize?: number
	currentPage?: number
	slots?: Record<string, KDatatableSlot>
	virtualScroll?: boolean
	itemHeight?: number | ((row: TDataRow, index: number) => number)
	gap?: number
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
	layout?: KDataIteratorLayout
	columns?: number | string
	showLayoutToggle?: boolean
	iteratorItems?: TDataRow[]
	inMemoryDatasetRows?: TDataRow[]
	displayRows?: TDataRow[]
	pageRows?: TDataRow[]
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
	bindContainerRef?: (el: unknown) => void
	onScroll?: (e: Event | UIEvent) => void
	onKeyDownDown?: () => void
	onKeyDownUp?: () => void
	error?: unknown
	retry?: () => Promise<void> | void
	dpRowCount?: number
	dpRowCountMeta?: IRowCountMeta | null
	isRowCountApproximate?: boolean
	activeFilter?: KDatatablePresetFilter | null
	setCurrentPage?: (page: number) => void
	setPageSize?: (size: number) => void
	setLayout?: (layout: KDataIteratorLayout) => void
	continueLoading?: () => void
}>(), {
	visibleFields: null,
	rowActions: () => [],
	bulkActions: () => [],
	selectedRows: () => [],
	selectAll: false,
	selectAllScope: undefined,
	unselectedRows: () => [],
	filter: undefined,
	loading: false,
	isLoading: false,
	search: '',
	pageSize: undefined,
	effectivePageSize: 10,
	currentPage: 1,
	virtualScroll: false,
	itemHeight: 60,
	gap: 10,
	viewportHeight: 500,
	buffer: 5,
	urlPageParam: undefined,
	layout: 'list',
	columns: 3,
	showLayoutToggle: false,
	iteratorItems: () => [],
	inMemoryDatasetRows: undefined,
	displayRows: () => [],
	pageRows: () => [],
	startIndex: 0,
	topSpacerHeight: 0,
	bottomSpacerHeight: 0,
	containerCssVars: () => ({}),
	rowIdKey: 'id',
	getRowKey: (_row: TDataRow | object | string | number | null | undefined, index: number) => index,
	isRowSelected: () => false,
	isRowIndeterminate: () => false,
	isAllSelected: false,
	isIndeterminate: false,
	handleSelectAll: () => {},
	toggleRow: () => {},
	bindContainerRef: () => {},
	onScroll: () => {},
	onKeyDownDown: () => {},
	onKeyDownUp: () => {},
	error: undefined,
	retry: () => {},
	dpRowCount: 0,
	dpRowCountMeta: null,
	isRowCountApproximate: false,
	activeFilter: null,
	setCurrentPage: undefined,
	setPageSize: undefined,
	setLayout: undefined,
	continueLoading: undefined
})

const emit = defineEmits<{
	(e: 'update:currentPage' | 'update:pageSize' | 'update:columns', value: number): void
	(e: 'update:search', value: string): void
	(e: 'update:selectedRows' | 'update:unselectedRows', value: TDataRow[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:filter', value: KDatatablePresetFilter | null): void
	(e: 'update:layout', value: KDataIteratorLayout): void
}>()

const onUpdateCurrentPage = (page: number) => {
	if (props.setCurrentPage) {
		props.setCurrentPage(page)
	} else {
		emit('update:currentPage', page)
	}
}

const onUpdatePageSize = (size: number) => {
	if (props.setPageSize) {
		props.setPageSize(size)
	} else {
		emit('update:pageSize', size)
	}
}

const onLoadMore = () => {
	if (props.continueLoading) {
		props.continueLoading()
	} else if (typeof props.dataProvider?.setCurrentPage === 'function') {
		props.dataProvider.setCurrentPage(props.currentPage)
	}
}

const onUpdateLayout = (next: KDataIteratorLayout) => {
	if (props.setLayout) {
		props.setLayout(next)
	} else {
		emit('update:layout', next)
	}
}

const isGridLayout = computed(() => props.layout === 'grid')
const normalizedColumns = computed(() => normalizeIteratorColumns(props.columns, 3))
const rootCssVars = computed(() => ({
	'--k-data-iterator-gap': (props.gap ?? 10) + 'px',
	'--k-data-iterator-columns': String(normalizedColumns.value)
}))

const componentSlots = useSlots()
const errorSlot = computed(() => props.slots?.error || componentSlots.error)

const resolvedLoading = computed(() => Boolean(props.isLoading || props.loading))
const hasData = computed(() => (props.virtualScroll ? (props.displayRows.length > 0 || props.iteratorItems.length > 0) : props.pageRows.length > 0))
const showNoRecord = computed(() => !resolvedLoading.value && !hasData.value && !props.error)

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
