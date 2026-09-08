<template lang="pug">
.k-datatable.modern-datatable(:style="{ '--page-size': dataProvider?.pageSize?.value || 10 }" role="region" :aria-label="t('Data Table')")
	.header(v-if="bulkActions && bulkActions.length > 0 && selectedRows.length > 0")
		.selected-count {{ t('{count} items selected').replace('{count}', selectedRows.length.toString()) }}
		KBulkActions.bulk-actions(:bulkActions="bulkActions" :selectedRows="selectedRows" :selectAll="selectAll")
	
	.k-datatable-wrapper
		.loading-overlay(v-if="dataProvider.loading.value")
			.spinner
		
		table(role="grid" :aria-busy="dataProvider.loading.value")
			thead
				tr
					th.check-cell(v-if="bulkActions && bulkActions.length > 0")
						KCheckbox(v-model="selectAll")
					th(v-for="field in visibleFields || dataProvider.fields" :key="field" :data-field="field" :style="getColumnStyle(field)")
						component(v-if="getHeaderSlot(field)" :is="getHeaderSlot(field)" :field="field")
						span(v-else) {{ columnHeaders?.[field] ?? field }}
					th.actions-cell(v-if="rowActions && rowActions.length > 0") {{ t('Actions') }}
			
			tbody
				tr.empty-row(v-if="!dataProvider.loading.value && (!dataProvider.pageData.value || dataProvider.pageData.value.length === 0)")
					td.empty-state(:colspan="(visibleFields || dataProvider.fields || []).length + (bulkActions && bulkActions.length > 0 ? 1 : 0) + (rowActions && rowActions.length > 0 ? 1 : 0)")
						span(v-if="dataProvider.filter.value?.active") {{ emptyFilterStateText || t('No result found for filter') }}
						span(v-else) {{ emptyStateText || t('No result') }}
				tr(v-for="(row, index) in dataProvider.pageData.value" :key="index" :class="{ 'selected': selectedRows.includes(row) }")
					td.check-cell(v-if="bulkActions && bulkActions.length > 0")
						KCheckbox(:value="row" v-model="selectedRows")
					td(v-for="visibleField in visibleFields || dataProvider.fields" :key="visibleField" :data-field="visibleField" :style="getColumnStyle(visibleField)")
						component(v-if="getCellSlot(visibleField)" :is="getCellSlot(visibleField)" :row="row" :field="visibleField" :value="row[visibleField]")
						span(v-else) {{ row[visibleField] }}
					td.actions-cell(v-if="rowActions && rowActions.length > 0")
						.action-buttons
							KTooltip(
								v-for="rowAction in rowActions" 
								:key="rowAction.label" 
								:text="rowAction.label"
								:disabled="!(rowAction.iconOnly || !!rowAction.icon)"
							)
								KButton.action-btn(
									:type="rowAction.type || 'default'"
									:iconOnly="rowAction.iconOnly || !!rowAction.icon"
									size="small" 
									@click="rowAction.action(row)"
								)
									template(#icon v-if="rowAction.icon")
										KIcon(:iconname="rowAction.icon" :width="16" :height="16")
									template(#default v-if="!rowAction.iconOnly && !rowAction.icon") {{ rowAction.label }}

	.footer
		KPagination.pagination(:dataProvider="dataProvider")
</template>

<script setup lang="ts">
import { ADataProvider } from '@katlux/providers'
import type { IKDatatableAction } from '@katlux/providers'

const nuxtApp = useNuxtApp?.()
const t = (key: string) => nuxtApp?.$t ? nuxtApp.$t(key) : key

// Define models using Vue 3.5 defineModel
const selectedRows = defineModel<any[]>('selectedRows', { default: () => [] })
const selectAll = defineModel<boolean>('selectAll', { default: false })

const props = defineProps<{
	dataProvider: ADataProvider
	visibleFields: Array<string> | null
	rowActions: Array<IKDatatableAction>
	bulkActions: Array<IKDatatableAction>
	cellSlots?: Record<string, any>
	headerSlots?: Record<string, any>
	columnHeaders?: Record<string, string>
	columnWidths?: Record<string, string>
	emptyStateText?: string
	emptyFilterStateText?: string
}>()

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
		overflow: hidden;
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
					text-align: right;
				}
			}
		}

		tbody {
			tr {
				transition: all var(--transition-fast);

				td {
					padding: var(--gap-md);
					border-bottom: 1px solid var(--neutral-100);
					color: var(--font-color-primary);
					font-size: var(--font-size-md);

					&.check-cell {
						text-align: center;
					}

					&.actions-cell {
						text-align: right;
					}

					&.empty-state {
						text-align: center;
						padding: var(--gap-xl, 24px);
						color: var(--font-color-secondary, #666);
					}
				}

				&:last-child td {
					border-bottom: none;
				}

				&:hover {
					background-color: var(--table-row-hover);
				}

				&.selected {
					background-color: var(--table-row-selected);
					color: var(--table-row-selected-text, inherit);
					
					td {
						border-bottom-color: rgba(255, 255, 255, 0.1);
						color: var(--table-row-selected-text, inherit);
					}
				}
			}
		}
	}

	.action-buttons {
		display: flex;
		gap: var(--gap-sm);
		justify-content: flex-end;
	}

	.footer {
		padding: 4px 0;
	}
}

.spinner {
	width: 40px;
	height: 40px;
	border: 3px solid var(--neutral-200);
	border-radius: 50%;
	border-top-color: var(--primary-500);
	animation: spin 1s ease-in-out infinite;
}

@keyframes spin {
	to { transform: rotate(360deg); }
}
</style>
