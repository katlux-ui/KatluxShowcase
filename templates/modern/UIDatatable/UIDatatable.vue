<template lang="pug">
.ui-datatable.modern-datatable(:style="{ '--page-size': dataProvider?.pageSize?.value || 10 }")
	.header(v-if="bulkActions && bulkActions.length > 0 && selectedRows.length > 0")
		.selected-count {{ selectedRows.length }} items selected
		UIBulkActions.bulk-actions(:bulkActions="bulkActions" :selectedRows="selectedRows" :selectAll="selectAll")
	
	.ui-datatable-wrapper
		.loading-overlay(v-if="dataProvider.loading.value")
			.spinner
		
		table
			thead
				tr
					th.check-cell(v-if="bulkActions && bulkActions.length > 0")
						UICheckbox(v-model="selectAll")
					th(v-for="field in visibleFields || dataProvider.fields" :key="field") {{ field }}
					th.actions-cell(v-if="rowActions && rowActions.length > 0") Actions
			
			tbody
				tr(v-for="(row, index) in dataProvider.pageData.value" :key="index" :class="{ 'selected': selectedRows.includes(row) }")
					td.check-cell(v-if="bulkActions && bulkActions.length > 0")
						UICheckbox(:value="row" v-model="selectedRows")
					td(v-for="visibleField in visibleFields || dataProvider.fields" :key="visibleField") {{ row[visibleField] }}
					td.actions-cell(v-if="rowActions && rowActions.length > 0")
						.action-buttons
							UIButton.action-btn(
								v-for="rowAction in rowActions" 
								:key="rowAction.label" 
								:type="rowAction.type || 'secondary'"
								size="small" 
								@click="rowAction.action(row)"
							) {{ rowAction.label }}

	.footer
		UIPagination.pagination(:dataProvider="dataProvider")
</template>

<script setup lang="ts">
import { ADataProvider } from '../../../components/NUIToolkit/services/DataProvider/ADataProvider'
import type { IUIDatatableAction } from '../../../components/NUIToolkit/services/types'
import UIBulkActions from '../../../components/NUIToolkit/presentation/UIDatatable/UIBulkActions.global.vue'
import UIPagination from '../../../components/NUIToolkit/presentation/UIDatatable/UIPagination.global.vue'

// Define models using Vue 3.5 defineModel
const selectedRows = defineModel<any[]>('selectedRows', { default: [] })
const selectAll = defineModel<boolean>('selectAll', { default: false })

defineProps<{
	dataProvider: ADataProvider
	visibleFields: Array<string> | null
	rowActions: Array<IUIDatatableAction>
	bulkActions: Array<IUIDatatableAction>
}>()
</script>

<style lang="scss" scoped>
.modern-datatable {
	--page-height: 50px;
	width: 100%;
	display: flex;
	flex-direction: column;
	gap: 16px;
	font-family: inherit;

	.header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 12px 24px;
		background: #f8fafc;
		border-radius: 12px;
		border: 1px solid #e2e8f0;

		.selected-count {
			font-weight: 600;
			color: #475569;
		}
	}

	.ui-datatable-wrapper {
		position: relative;
		border-radius: 16px;
		box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
		background: white;
		overflow: hidden;
		border: 1px solid #e2e8f0;

		.loading-overlay {
			position: absolute;
			top: 0;
			left: 0;
			right: 0;
			bottom: 0;
			background: rgba(255, 255, 255, 0.7);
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
			background: #f8fafc;
			
			th {
				padding: 16px;
				font-weight: 600;
				text-align: left;
				color: #475569;
				font-size: 0.875rem;
				letter-spacing: 0.05em;
				text-transform: uppercase;
				border-bottom: 1px solid #e2e8f0;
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
				transition: all 0.2s ease;

				td {
					padding: 16px;
					border-bottom: 1px solid #f1f5f9;
					color: #334155;
					font-size: 0.95rem;

					&.check-cell {
						text-align: center;
					}

					&.actions-cell {
						text-align: right;
					}
				}

				&:last-child td {
					border-bottom: none;
				}

				&:hover {
					background-color: #f1f5f9;
				}

				&.selected {
					background-color: #eff6ff;
					
					td {
						border-bottom-color: #dbeafe;
					}
				}
			}
		}
	}

	.action-buttons {
		display: flex;
		gap: 8px;
		justify-content: flex-end;
	}

	.footer {
		padding: 4px 0;
	}
}

.spinner {
	width: 40px;
	height: 40px;
	border: 3px solid #e2e8f0;
	border-radius: 50%;
	border-top-color: #3b82f6;
	animation: spin 1s ease-in-out infinite;
}

@keyframes spin {
	to { transform: rotate(360deg); }
}
</style>
