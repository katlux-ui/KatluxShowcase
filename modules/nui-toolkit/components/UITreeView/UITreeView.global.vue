<script lang="ts" setup>
import { computed, h, useSlots, resolveComponent } from 'vue'
import { CTreeClientDataProvider, type ITreeNode } from '@nui/providers/services/DataProvider/CTreeClientDataProvider'
import UIDatatable from '../UIDatatable/UIDatatable.global.vue'
import type { IUIDatatableAction } from '@nui/providers/services/types'

interface Props {
	dataProvider: CTreeClientDataProvider
	columns: { field: string; header: string; width?: string }[]
	treeColumnIndex?: number
	bulkActions?: IUIDatatableAction[]
	rowActions?: IUIDatatableAction[]
}

const props = withDefaults(defineProps<Props>(), {
	treeColumnIndex: 0,
	bulkActions: () => [],
	rowActions: () => []
})

// Get visible fields from columns
const visibleFields = computed(() => props.columns.map(col => col.field))

// Get the tree column field name
const treeColumnField = computed(() => props.columns[props.treeColumnIndex]?.field)

// Create slot functions to pass to UIDatatable
const slots = useSlots()
const cellSlots = computed(() => {
	const result: Record<string, any> = {}
	
	// Add tree column slot
	const treeField = treeColumnField.value
	if (treeField) {
		result[`cell-${treeField}`] = (slotProps: { row: any; field: string; value: any }) => {
			const node = slotProps.row.__treeNode as ITreeNode
			if (!node) return h('span', slotProps.value)
			
			return h('div', { 
				class: 'tree-cell',
				style: { paddingLeft: `${node.depth * 24}px` }
			}, [
				// Toggle button or spacer
				node.hasChildren
					? h('div', { 
						class: 'tree-toggle',
						onClick: () => props.dataProvider.toggleNode(node.id)
					}, [
						h(resolveComponent('UIIcon'), { 
							iconname: 'chevron',
							width: 12,
							height: 12,
							rotate: node.isExpanded ? '90' : '0'
						})
					])
					: h('div', { class: 'tree-spacer' }),
				// Content
				h('span', { class: 'tree-content' }, slotProps.value)
			])
		}
	}
	
	// Forward any slots from parent
	for (const slotName in slots) {
		result[slotName] = (slotProps: any) => slots[slotName]?.(slotProps)
	}
	
	return result
})
</script>

<template lang="pug">
.UITreeView
	UIDatatable(
		:dataProvider="props.dataProvider"
		:visibleFields="visibleFields"
		:bulkActions="props.bulkActions"
		:rowActions="props.rowActions"
		:cellSlots="cellSlots"
	)
</template>

<style lang="scss" scoped>
.UITreeView {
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
