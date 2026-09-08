<template lang="pug">
.k-datatable.modern-datatable(:style="{ '--page-size': dpPageSize || 10 }" role="region" :aria-label="t('Data Table')")
	.header(v-if="props.bulkActions && props.bulkActions.length > 0 && selectedRows.length > 0")
		.selected-count {{ t('{count} items selected').replace('{count}', (selectedRows?.length || 0).toString()) }}
		KBulkActions.bulk-actions(:bulkActions="props.bulkActions" :selectedRows="selectedRows" :selectAll="selectAll")
	
	.k-datatable-wrapper
		.loading-overlay(v-if="isLoading")
			.spinner
		
		table(role="grid" :aria-busy="isLoading")
			thead
				tr
					th.check-cell(v-if="props.bulkActions && props.bulkActions.length > 0")
						KCheckbox(v-model="selectAll")
					th(v-for="field in visibleFields || props.dataProvider.fields" :key="field" :data-field="field" :style="getColumnStyle(field)")
						component(v-if="getHeaderSlot(field)" :is="getHeaderSlot(field)" :field="field")
						span(v-else) {{ columnHeaders?.[field] ?? field }}
					th.actions-cell(v-if="props.rowActions && props.rowActions.length > 0") {{ t('Actions') }}
			
			tbody
				tr.empty-row(v-if="!isLoading && (!pageRows || pageRows.length === 0)")
					td.empty-state(:colspan="(visibleFields || props.dataProvider.fields || []).length + (props.bulkActions && props.bulkActions.length > 0 ? 1 : 0) + (props.rowActions && props.rowActions.length > 0 ? 1 : 0)")
						span(v-if="dpFilter?.active || props.dataProvider.filter?.value?.active") {{ props.emptyFilterStateText || t('No result found for filter') }}
						span(v-else) {{ props.emptyStateText || t('No result') }}
				tr(v-for="(row, index) in pageRows" :key="getRowKey(row, index)" :class="{ 'selected': isRowSelected(row) }")
					td.check-cell(v-if="props.bulkActions && props.bulkActions.length > 0")
						KCheckbox(:value="row" v-model="selectedRows")
					td(v-for="visibleField in visibleFields || props.dataProvider.fields" :key="visibleField" :data-field="visibleField" :style="getColumnStyle(visibleField)")
						component(v-if="getCellSlot(visibleField)" :is="getCellSlot(visibleField)" :row="row" :field="visibleField" :value="row[visibleField]")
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

	.footer
		KPagination.pagination(:dataProvider="props.dataProvider")
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ADataProvider } from '@katlux/providers'
import type { IKDatatableAction } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useDataProvider } from '#toolkit/composables/useDataProvider'

const { t } = useKatluxI18n()

const props = withDefaults(defineProps<{
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: Array<IKDatatableAction>
	bulkActions?: Array<IKDatatableAction>
	selectedRows?: any[]
	selectAll?: boolean
	cellSlots?: Record<string, any>
	headerSlots?: Record<string, any>
	columnHeaders?: Record<string, string>
	columnWidths?: Record<string, string>
	emptyStateText?: string
	emptyFilterStateText?: string
}>(), {
	visibleFields: null,
	rowActions: () => [],
	bulkActions: () => [],
	selectedRows: () => [],
	selectAll: false,
	cellSlots: undefined,
	headerSlots: undefined,
	columnHeaders: undefined,
	columnWidths: undefined,
	emptyStateText: '',
	emptyFilterStateText: ''
})

const emit = defineEmits<{
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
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

const isRowSelected = (row: any) => {
	const idKey = (props.dataProvider as any)?.idKey || 'id'
	const rowId = row?.[idKey] ?? row?.id ?? row?._id ?? row
	return (selectedRows.value || []).some((r: any) => (r?.[idKey] ?? r?.id ?? r?._id ?? r) === rowId || r === row)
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

const { pageData, filter: dpFilter, loading: dpLoading, initialLoad: dpInitialLoad, pageSize: dpPageSize } = useDataProvider(props.dataProvider)
const pageRows = computed(() => pageData.value || [])

const isLoading = computed(() => {
	return dpLoading.value || dpInitialLoad.value || false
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
					width: 1%;
					white-space: nowrap;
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
						width: 1%;
						white-space: nowrap;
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
