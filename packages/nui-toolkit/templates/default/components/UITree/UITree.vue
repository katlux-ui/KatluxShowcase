<template lang="pug">
.UITree
	UILoader(:loading="isLoading" overlay)
	.tree-list
		.tree-node(
			v-for="row in visibleRows"
			:key="row[idKey] || row.id"
			:class="{ 'has-children': row.__treeNode?.hasChildren }"
			:style="{ paddingLeft: ((row.__treeNode?.depth || 0) * 20) + 'px' }"
		)
			.node-content
				// Toggle
				.tree-toggle(
					v-if="row.__treeNode?.hasChildren" 
					@click="toggleNode(row.__treeNode?.id)"
					:class="{ expanded: row.__treeNode?.isExpanded }"
				)
					UIIcon(iconname="chevron" :width="12" :height="12" :rotate="row.__treeNode?.isExpanded ? '90' : '0'")
				
				.tree-spacer(v-else)

				// Content
				.node-label(@click="onNodeClick(row)")
					.selection-control(v-if="selectable") 
						// Always show selection control if selectable (implied by usage in picker)
						// In future we might want a 'selectable' prop on row or tree
						UICheckbox(
							:modelValue="isNodeSelected(row)"
							@update:modelValue="onNodeClick(row)"
							@click.stop
						)

					slot(name="item" :node="row.__treeNode" :data="row")
						slot(name="default" :node="row.__treeNode" :data="row")
							// Default content
							.default-item
								UIIcon(v-if="iconField && row[iconField]" :iconname="row[iconField]" :width="16" :height="16")
								span {{ row[labelField] }}

</template>

<script lang="ts" setup>
import type { Ref } from 'vue'
import type { ITreeNode } from '@nui/providers/services/types.ts'
import UICheckbox from '@nui/toolkit/components/UICheckbox/UICheckbox.global.vue'
import UILoader from '../../../../components/UILoader/UILoader.global.vue'

const props = defineProps<{
	visibleRows: any[] // Rows with __treeNode attached
	expandedNodes: Set<string | number>
	labelField: string
	iconField: string
	disabled: boolean
	multiSelect: boolean
	isNodeSelected: (node: any) => boolean
	toggleNode: (id: string | number) => void
	selectable: boolean
	dataProvider?: {
		loading: Ref<boolean>
		initialLoad?: Ref<boolean>
	}
}>()

// Helper to get ID if needed, but we use row[idKey] or row.id in key
const idKey = 'id' // Simplify for now, or pass as prop if needed. usually id.

const emit = defineEmits<{
	(e: 'select', row: any): void
}>()

function onNodeClick(row: any) {
	if (!props.disabled) {
		emit('select', row)
	}
}

const isLoading = computed(() => props.dataProvider?.loading?.value || props.dataProvider?.initialLoad?.value || false)
</script>

<style lang="scss" scoped>
.UITree {
	width: 100%;
	position: relative; // Ensure loader overlay is contained
	
	.tree-list {
		display: flex;
		flex-direction: column;
	}
	
	.tree-node {
		display: flex;
		align-items: center;
		padding: 4px 8px;
		min-height: 32px;
		transition: background-color 0.2s;
		
		&:hover {
			background-color: var(--hover-bg, #f5f5f5);
		}
		
		.node-content {
			display: flex;
			align-items: center;
			width: 100%;
			gap: 4px;
		}
		
		.tree-toggle {
			cursor: pointer;
			display: inline-flex;
			align-items: center;
			justify-content: center;
			width: 20px;
			height: 20px;
			border-radius: 4px;
			flex-shrink: 0;
			
			&:hover {
				background-color: var(--hover-light, #e0e0e0);
			}
		}
		
		.tree-spacer {
			width: 20px;
			height: 20px;
			flex-shrink: 0;
		}
		
		.node-label {
			flex: 1;
			display: flex;
			align-items: center;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.selection-control {
			margin-right: 8px;
			display: flex;
			align-items: center;
		}
		
		.default-item {
			display: flex;
			align-items: center;
			gap: 6px;
		}
	}
}
</style>
