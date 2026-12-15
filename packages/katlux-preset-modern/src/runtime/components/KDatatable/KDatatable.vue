<template lang="pug">
.k-datatable.modern-datatable(
	:class="{ 'is-virtual-scroll': props.virtualScroll }"
	:style="rootStyle"
	role="region"
	:aria-label="t('Data Table')"
)
	.header(v-if="props.bulkActions && props.bulkActions.length > 0 && (selectedRows.length > 0 || selectAll)")
		.selected-count {{ selectedInfoText }}
		KBulkActions.bulk-actions(:bulkActions="props.bulkActions" :selectedRows="selectedRows" :selectAll="selectAll" :unselectedRows="unselectedRows" :totalCount="dpRowCount" :filter="dpFilter" :idKey="rowIdKey" :datasetRows="inMemoryDatasetRows")
	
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
					th(v-for="field in visibleFields || dpFields" :key="field" :data-field="field" :style="getColumnStyle(field)")
						component(v-if="getHeaderSlot(field)" :is="getHeaderSlot(field)" :field="field")
						span(v-else) {{ columnHeaders?.[field] ?? field }}
					th.actions-cell(v-if="props.rowActions && props.rowActions.length > 0") {{ t('Actions') }}
			
			tbody
				tr.error-row(v-if="!isLoading && error && (!datatableItems || datatableItems.length === 0)")
					td.error-state(:colspan="Math.max(1, totalColspan)" role="alert")
						component(v-if="errorSlot" :is="errorSlot" :error="error" :retry="retry")
						.k-virtual-error-inline(v-else)
							KIcon(iconname="warning" :width="16" :height="16")
							span.k-virtual-error-message {{ formatVirtualErrorMessage(error, t('Failed to load data')) }}
							KButton(size="small" type="light" @click="retry") {{ t('Retry') }}
				tr.empty-row(v-else-if="!isLoading && (!datatableItems || datatableItems.length === 0)")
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
					:class="{ 'k-error-row': Boolean(row?.__error), 'selected': !row?.__error && isRowSelected(row), 'active-focus': focusedIndex === (props.virtualScroll ? startIndex + index : index) }"
					:style="getRowStyle(row, index)"
				)
					td.error-state(v-if="row?.__error" :colspan="Math.max(1, totalColspan)" role="alert")
						component(v-if="errorSlot" :is="errorSlot" :error="row.error ?? error" :row="row" :retry="retry")
						.k-virtual-error-inline(v-else)
							KIcon(iconname="warning" :width="16" :height="16")
							span.k-virtual-error-message {{ formatVirtualErrorMessage(row.error ?? error, t('Failed to load data')) }}
							KButton(size="small" type="light" @click="retry") {{ t('Retry') }}
					template(v-else)
						td.check-cell(v-if="props.bulkActions && props.bulkActions.length > 0")
							KCheckbox(:model-value="isRowSelected(row)" :indeterminate="isRowIndeterminate(row)" @update:model-value="toggleRow(row)" :idKey="rowIdKey")
						td(v-for="visibleField in visibleFields || dpFields" :key="visibleField" :data-field="visibleField" :style="getColumnStyle(visibleField)")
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
		KPagination.pagination(:dataProvider="props.dataProvider" :urlPageParam="props.urlPageParam" @update:currentPage="emit('update:currentPage', $event)" @update:pageSize="emit('update:pageSize', $event)")
</template>

<script setup lang="ts">
import { computed, useSlots, type Component, type Slot } from 'vue'
import type { ADataProvider, IKDatatableAction, TDataRow } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useVirtualDataset, formatVirtualErrorMessage } from '#toolkit/composables/useVirtualDataset'

type TDatatableSlot = Slot | Component | undefined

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
	currentPage?: number
	pageSize?: number
	cellSlots?: Record<string, TDatatableSlot>
	headerSlots?: Record<string, TDatatableSlot>
	columnHeaders?: Record<string, string>
	columnWidths?: Record<string, string>
	emptyStateText?: string
	emptyFilterStateText?: string
	virtualScroll?: boolean
	itemHeight?: number | ((row: TDataRow, index: number) => number)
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
	(e: 'update:selectedRows' | 'update:unselectedRows', value: TDataRow[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:currentPage' | 'update:pageSize', value: number): void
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

const selectAllScope = computed({
	get: () => props.selectAllScope,
	set: (val) => {
		if (val !== undefined) {
			emit('update:selectAllScope', val)
		}
	}
})

const pageSize = computed({
	get: () => props.pageSize,
	set: (val) => {
		if (val !== undefined) {
			emit('update:pageSize', val)
		}
	}
})

const {
	datatableItems,
	inMemoryDatasetRows,
	displayRows,
	startIndex,
	topSpacerHeight,
	bottomSpacerHeight,
	containerRef,
	onScroll,
	containerCssVars,
	rowIdKey,
	getRowKey,
	isRowSelected,
	isRowIndeterminate,
	isAllSelected,
	isIndeterminate,
	handleSelectAll,
	toggleRow,
	focusedIndex,
	handleKeyDown,
	effectivePageSize,
	isLoading,
	error,
	retry,
	dpRowCount,
	dpFilter,
	dpFields,
	isCellEncrypted
} = useVirtualDataset({
	dataProvider: () => props.dataProvider,
	virtualScroll: computed(() => props.virtualScroll),
	itemHeight: computed(() => props.itemHeight || 50),
	viewportHeight: computed(() => props.viewportHeight || 500),
	buffer: computed(() => props.buffer ?? 5),
	pageSize,
	selectedRows,
	selectAll,
	unselectedRows,
	selectAllScope
})

const slots = useSlots()
const errorSlot = computed(() => props.cellSlots?.error || slots.error)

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

const getRowStyle = (row: TDataRow, index: number) => {
	if (typeof props.itemHeight !== 'function') return undefined
	const absIndex = props.virtualScroll ? startIndex.value + index : index
	const h = props.itemHeight(row, absIndex)
	if (typeof h === 'number' && Number.isFinite(h) && h > 0) {
		return {
			'--k-datatable-row-height': `${h}px`,
			height: `${h}px`
		}
	}
	return undefined
}

const rootStyle = computed(() => {
	const styles: Record<string, string> = {}
	if (typeof props.itemHeight === 'number' && props.itemHeight > 0) {
		styles['--k-datatable-row-height'] = `${props.itemHeight}px`
	}
	if (props.virtualScroll) {
		return {
			...containerCssVars.value,
			'--k-datatable-viewport-height': `${props.viewportHeight || 500}px`,
			...styles
		}
	}
	return {
		'--page-size': String(effectivePageSize.value),
		...styles
	}
})

const totalColspan = computed(() => {
	const fieldsCount = (props.visibleFields || dpFields.value || []).length
	const checkCount = props.bulkActions && props.bulkActions.length > 0 ? 1 : 0
	const actionCount = props.rowActions && props.rowActions.length > 0 ? 1 : 0
	return fieldsCount + checkCount + actionCount
})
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
			tr:not(.k-virtual-spacer):not(.empty-row):not(.error-row) {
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

			td.error-state {
				text-align: center;
				padding: var(--gap-xs, 4px) var(--gap-md, 16px);
				color: var(--error-color, #ef4444);
				background-color: var(--error-color-light, #fef2f2);
				white-space: normal;

				.k-virtual-error-inline {
					display: inline-flex;
					align-items: center;
					justify-content: center;
					gap: var(--gap-sm, 8px);
					flex-wrap: wrap;
				}
			}

			tr.error-row td.error-state {
				padding: var(--gap-xl);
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
