<template lang="pug">
.k-datatable(
	:class="{ 'is-virtual-scroll': props.virtualScroll }"
	:style="props.virtualScroll ? { ...containerCssVars, '--k-datatable-viewport-height': (props.viewportHeight || 500) + 'px' } : { '--page-size': effectivePageSize }"
	role="region"
	:aria-label="t('Data Table')"
)
	KGrid(:flex-child="true" align="stretch" direction="column")
		.datatable-container(
			:ref="props.bindContainerRef"
			@scroll="props.virtualScroll ? props.onScroll($event) : undefined"
			@keydown="props.handleKeyDown"
			:tabindex="0"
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
							v-for="field in visibleFields || dpFields"
							:key="field"
							:data-field="field"
							:style="getColumnStyle(field)"
						)
							component(v-if="getHeaderSlot(field)" :is="getHeaderSlot(field)" :field="field")
							span(v-else) {{ columnHeaders?.[field] ?? field }}
						th(v-if="props.rowActions && props.rowActions.length > 0")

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
							.k-refill-capped-state(v-if="props.dpRowCountMeta?.refillCapped && props.dpRowCountMeta?.hasMore")
								span.k-refill-capped-message {{ t('More results may be available') }}
								KButton(size="small" type="light" :aria-label="t('Continue loading more results')" @click="onLoadMore") {{ t('Continue loading') }}
							span(v-else-if="dpFilter?.active") {{ props.emptyFilterStateText || t('No result found for filter') }}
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
						:class="{ 'k-error-row': Boolean(row?.__error), 'selected': !row?.__error && isRowSelected(row), 'active-focus': focusedIndex === (props.virtualScroll ? startIndex + index : index), 'alt-row': (props.virtualScroll ? (startIndex + index) % 2 === 1 : index % 2 === 1) }"
						:style="getRowStyle(row, index)"
					)
						td.error-state(v-if="row?.__error" :colspan="Math.max(1, totalColspan)" :role="(index === 0 || !displayRows[index - 1]?.__error) ? 'alert' : undefined")
							component(v-if="errorSlot" :is="errorSlot" :error="row.error ?? error" :row="row" :retry="retry")
							.k-virtual-error-inline(v-else)
								KIcon(iconname="warning" :width="16" :height="16")
								span.k-virtual-error-message {{ formatVirtualErrorMessage(row.error ?? error, t('Failed to load data')) }}
								KButton(size="small" type="light" @click="retry") {{ t('Retry') }}
						template(v-else)
							td.check(v-if="props.bulkActions && props.bulkActions.length > 0")
								KCheckbox(:model-value="isRowSelected(row)" :indeterminate="isRowIndeterminate(row)" @update:model-value="toggleRow(row)" :idKey="rowIdKey")
							td(
								v-for="visibleField in visibleFields || dpFields"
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
			KBulkActions.bulk-actions(v-if="props.bulkActions && props.bulkActions.length > 0" :bulkActions="props.bulkActions" :selectedRows="props.selectedRows" :selectAll="props.selectAll" :unselectedRows="props.unselectedRows" :totalCount="props.dpRowCount" :filter="props.activeFilter" :idKey="props.rowIdKey" :datasetRows="props.inMemoryDatasetRows")
			KPagination.pagination(
				:currentPage="props.currentPage"
				:pageSize="props.effectivePageSize"
				:totalItems="props.dpRowCount"
				:rowCountMeta="props.dpRowCountMeta"
				:urlPageParam="props.urlPageParam"
				@update:currentPage="onUpdateCurrentPage"
				@update:pageSize="onUpdatePageSize"
				@load-more="onLoadMore"
			)
		.footer.virtual-footer(v-else-if="props.bulkActions && props.bulkActions.length > 0")
			KBulkActions.bulk-actions(:bulkActions="props.bulkActions" :selectedRows="props.selectedRows" :selectAll="props.selectAll" :unselectedRows="props.unselectedRows" :totalCount="props.dpRowCount" :filter="props.activeFilter" :idKey="props.rowIdKey" :datasetRows="props.inMemoryDatasetRows")
</template>

<script setup lang="ts">
import { computed, useSlots } from 'vue'
import type { ADataProvider, IKDatatableAction, IRowCountMeta, TDataRow } from '@katlux/providers'
import type { KDatatablePresetFilter, KDatatableSlot } from '@katlux/toolkit/types'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { formatVirtualErrorMessage } from '#toolkit/composables/useVirtualDataset'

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
	effectivePageSize?: number
	cellSlots?: Record<string, KDatatableSlot>
	headerSlots?: Record<string, KDatatableSlot>
	columnHeaders?: Record<string, string>
	columnWidths?: Record<string, string>
	emptyStateText?: string
	emptyFilterStateText?: string
	virtualScroll?: boolean
	itemHeight?: number | ((row: TDataRow, index: number) => number)
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
	datatableItems?: TDataRow[]
	inMemoryDatasetRows?: TDataRow[]
	displayRows?: TDataRow[]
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
	focusedIndex?: number
	handleKeyDown?: (e: KeyboardEvent) => void
	bindContainerRef?: (el: unknown) => void
	onScroll?: (e: Event | UIEvent) => void
	isLoading?: boolean
	error?: unknown
	retry?: () => Promise<void> | void
	dpRowCount?: number
	dpRowCountMeta?: IRowCountMeta | null
	isRowCountApproximate?: boolean
	dpFilter?: KDatatablePresetFilter | null
	dpFields?: string[]
	activeFilter?: KDatatablePresetFilter | null
	isCellEncrypted?: (val: unknown) => boolean
	setCurrentPage?: (page: number) => void
	setPageSize?: (size: number) => void
	continueLoading?: () => void
}>(), {
	visibleFields: null,
	rowActions: () => [],
	bulkActions: () => [],
	selectedRows: () => [],
	selectAll: false,
	selectAllScope: undefined,
	unselectedRows: () => [],
	currentPage: 1,
	pageSize: undefined,
	effectivePageSize: 10,
	virtualScroll: false,
	itemHeight: 40,
	viewportHeight: 500,
	buffer: 5,
	emptyStateText: 'no result',
	emptyFilterStateText: 'no result found for filter',
	urlPageParam: undefined,
	datatableItems: () => [],
	inMemoryDatasetRows: undefined,
	displayRows: () => [],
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
	focusedIndex: -1,
	handleKeyDown: () => {},
	bindContainerRef: () => {},
	onScroll: () => {},
	isLoading: false,
	error: undefined,
	retry: () => {},
	dpRowCount: 0,
	dpRowCountMeta: null,
	isRowCountApproximate: false,
	dpFilter: null,
	dpFields: () => [],
	activeFilter: null,
	isCellEncrypted: () => false,
	setCurrentPage: undefined,
	setPageSize: undefined,
	continueLoading: undefined
})

const emit = defineEmits<{
	(e: 'update:selectedRows' | 'update:unselectedRows', value: TDataRow[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:currentPage' | 'update:pageSize', value: number): void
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

const slots = useSlots()
const errorSlot = computed(() => props.cellSlots?.error || slots.error)

const getCellSlot = (fieldName: string) => {
	const slotName = 'cell-' + fieldName
	return props.cellSlots?.[slotName]
}

const getHeaderSlot = (fieldName: string) => {
	const slotName = 'header-' + fieldName
	return props.headerSlots?.[slotName] || props.cellSlots?.[slotName]
}

const getRowStyle = (row: TDataRow, index: number) => {
	if (typeof props.itemHeight !== 'function') return undefined
	const absIndex = props.virtualScroll ? props.startIndex + index : index
	const h = props.itemHeight(row, absIndex)
	if (typeof h === 'number' && Number.isFinite(h) && h > 0) {
		return {
			'--virtual-item-height': `${h}px`,
			height: `${h}px`
		}
	}
	return undefined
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

const totalColspan = computed(() => {
	const fieldsCount = (props.visibleFields || props.dpFields || []).length
	const checkCount = props.bulkActions && props.bulkActions.length > 0 ? 1 : 0
	const actionCount = props.rowActions && props.rowActions.length > 0 ? 1 : 0
	return fieldsCount + checkCount + actionCount
})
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
				td.error-state {
					text-align: center;
					padding: 6px 12px;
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
			}
			tr.error-row td.error-state {
				padding: 16px 20px;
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
