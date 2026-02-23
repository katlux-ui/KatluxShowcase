<template lang="pug">
.UITreeView
	UIDatatable(
		:dataProvider="dataProvider"
		:visibleFields="visibleFields"
		:bulkActions="bulkActions"
		:rowActions="rowActions"
		:cellSlots="cellSlots"
	)
</template>

<script lang="ts" setup>
import { computed, h, resolveComponent } from 'vue'
import type { ITreeViewColumn, IRowAction } from '@nui/toolkit/components/UITreeView/UITreeView.logic.ts'
import type { IUIDatatableAction, ITreeNode } from '@nui/providers/services/types.ts'
import UIDatatable from '@nui/toolkit/components/UIDatatable/UIDatatable.global.vue'

const props = defineProps<{
	// Props passed from Global Component
	columns: ITreeViewColumn[]
	visibleRows: ITreeNode[] // Not directly used by UIDatatable as it uses provider, but kept for interface match if needed or we can remove if global doesn't pass it. 
	// actually UIDatatable needs dataProvider. Global passes everything in v-bind="templateProps".
	// Global templateProps doesn't have dataProvider? Wait, let's check global.
	// Global has: visibleRows, expandedNodes, etc.
	// UIDatatable needs dataProvider.
	// We need to update Global to pass dataProvider too. 
	// BUT wait, existing UITreeView.vue props didn't have dataProvider.
	// The new design plan says: "Map UITreeView props to UIDatatable props: dataProvider: passed through".
	// So we need to add dataProvider to props here.
	
	dataProvider: any // Type as ADataProvider or similar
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

const visibleFields = computed(() => props.columns.map(col => col.field))
const treeColumnField = computed(() => props.columns[props.treeColumnIndex]?.field)

// Create cell slots for UIDatatable
const cellSlots = computed(() => {
	const result: Record<string, any> = {}
	
	const treeField = treeColumnField.value
	if (treeField) {
		result[`cell-${treeField}`] = (slotProps: { row: any; field: string; value: any }) => {
			const node = slotProps.row.__treeNode as ITreeNode
			// If no tree metadata, just render value
			if (!node) return h('span', slotProps.value)
			
			return h('div', { 
				class: 'tree-cell',
				style: { paddingLeft: `${node.depth * 24}px` }
			}, [
				// Toggle button
				node.hasChildren
					? h('div', { 
						class: 'tree-toggle',
						onClick: (e: Event) => {
							e.stopPropagation()
							props.toggleNode(node.id)
						}
					}, [
						h(resolveComponent('UIIcon'), { 
							iconname: 'chevron',
							width: 12,
							height: 12,
							rotate: node.isExpanded ? '90' : '0'
						})
					])
					: h('div', { class: 'tree-spacer' }),
				
				// Content (supports custom component from column def if we wanted, but basic text for now or passed slot)
				// UIDatatable doesn't expose column defs to cell slots directly easily unless we look it up.
				h('span', { class: 'tree-content' }, slotProps.value)
			])
		}
	}
	
	return result
})

</script>

<style lang="scss" scoped>
.UITreeView {
	width: 100%;
	
	:deep(.tree-cell) {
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
		
		.tree-spacer {
			width: 20px;
			display: inline-block;
		}
		
		.tree-content {
			flex: 1;
		}
	}
}
</style>
