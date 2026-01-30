<template lang="pug">
.UITreeView
	.tree-container
		table.tree-table
			thead
				tr
					th.checkbox-column(v-if="showCheckboxes")
						UICheckbox(:modelValue="selectAll" @update:modelValue="toggleSelectAll")
					th(v-for="(column, index) in columns" :key="index" :style="{ width: column.width }")
						| {{ column.header }}
					th.actions-column(v-if="rowActions && rowActions.length > 0") Actions
			
			tbody
				tr.tree-row(
					v-for="node in visibleRows" 
					:key="node.id"
					:class="{ selected: isRowSelected(node.data) }"
				)
					td.checkbox-column(v-if="showCheckboxes")
						UICheckbox(:modelValue="isRowSelected(node.data)" @update:modelValue="toggleRowSelection(node.data)")
					
					td(
						v-for="(column, colIndex) in columns" 
						:key="colIndex"
						:class="{ 'tree-column': colIndex === treeColumnIndex }"
					)
						.tree-cell(v-if="colIndex === treeColumnIndex" :style="{ paddingLeft: (node.depth * 24) + 'px' }")
							.tree-toggle(@click="toggleNode(node.id)" v-if="node.hasChildren")
								UIIcon(iconname="chevron" :width="12" :height="12" :rotate="node.isExpanded ? '90' : '0'")
							.tree-spacer(v-else style="width: 16px; display: inline-block;")
							.tree-content
								component(
									v-if="column.component"
									:is="column.component"
									v-bind="column.componentProps"
									:modelValue="node.data[column.field]"
								)
								span(v-else) {{ node.data[column.field] }}
						
						.cell-content(v-else)
							component(
								v-if="column.component"
								:is="column.component"
								v-bind="column.componentProps"
								:modelValue="node.data[column.field]"
							)
							span(v-else) {{ node.data[column.field] }}
					
					td.actions-column(v-if="rowActions && rowActions.length > 0")
						.row-actions
							button.action-btn(
								v-for="action in rowActions"
								:key="action.label"
								@click="action.action(node.data)"
							)
								UIIcon(v-if="action.icon" :name="action.icon" :widthPx="16" :heightPx="16")
								span {{ action.label }}

	UIBulkActions(v-if="showCheckboxes" :bulkActions="bulkActions" :selectedRows="selectedRows" :selectAll="selectAll")
</template>

<script lang="ts" setup>
import type { ITreeViewColumn, IRowAction } from '@nui/toolkit/components/UITreeView/UITreeView.logic'
import type { IUIDatatableAction } from '@nui/providers/services/types'

interface ITreeNode {
	data: any
	id: string | number
	depth: number
	hasChildren: boolean
	isExpanded: boolean
}

const props = defineProps<{
	columns: ITreeViewColumn[]
	visibleRows: ITreeNode[]
	treeColumnIndex: number
	bulkActions?: IUIDatatableAction[]
	rowActions?: IRowAction[]
	showCheckboxes: boolean
	selectedRows: any[]
	selectAll: boolean
	expandedNodes: Set<string | number>
	toggleNode: (id: string | number) => void
	toggleRowSelection: (row: any) => void
	toggleSelectAll: () => void
	isRowSelected: (row: any) => boolean
}>()
</script>

<style lang="scss" scoped>
.UITreeView {
	.tree-container {
		max-height: 600px;
		overflow-y: auto;
		border: 1px solid var(--border-color, #ddd);
		border-radius: 4px;
	}
	
	.tree-table {
		width: 100%;
		border-collapse: collapse;
		
		thead {
			position: sticky;
			top: 0;
			background: var(--header-bg, #f5f5f5);
			z-index: 10;
			
			th {
				padding: 12px;
				text-align: left;
				border-bottom: 2px solid var(--border-color, #ddd);
				font-weight: 600;
			}
		}
		
		tbody {
			tr.tree-row {
				border-bottom: 1px solid var(--border-light, #eee);
				transition: background-color 0.2s;
				
				&:hover {
					background-color: var(--hover-bg, #f9f9f9);
				}
				
				&.selected {
					background-color: var(--selected-bg, #e3f2fd);
				}
				
				td {
					padding: 8px 12px;
					
					&.tree-column {
						.tree-cell {
							display: flex;
							align-items: center;
							gap: 4px;
							
							.tree-toggle {
								cursor: pointer;
								display: inline-flex;
								align-items: center;
								justify-content: center;
								width: 20px;
								height: 20px;
								border-radius: 2px;
								
								&:hover {
									background-color: var(--hover-light, #e0e0e0);
								}
							}
							
							.tree-content {
								flex: 1;
								display: inline-flex;
								align-items: center;
								gap: 8px;
							}
						}
					}
				}
			}
		}
		
		.checkbox-column {
			width: 40px;
			text-align: center;
		}
		
		.actions-column {
			width: 120px;
			
			.row-actions {
				display: flex;
				gap: 8px;
				
				.action-btn {
					padding: 4px 8px;
					border: 1px solid var(--border-color, #ddd);
					background: white;
					border-radius: 4px;
					cursor: pointer;
					display: inline-flex;
					align-items: center;
					gap: 4px;
					font-size: 12px;
					
					&:hover {
						background-color: var(--hover-bg, #f0f0f0);
					}
				}
			}
		}
	}
}
</style>
