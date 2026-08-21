<template lang="pug">
.KTree(role="tree" :aria-label="t('Hierarchical Tree')")
	KLoader(:loading="isLoading" overlay)
	.tree-list
		.tree-node(
			v-for="row in visibleRows"
			:key="row[idKey] || row.id"
			:class="{ 'has-children': row.__treeNode?.hasChildren }"
			:style="{ paddingLeft: ((row.__treeNode?.depth || 0) * 20) + 'px' }"
			role="treeitem"
			:aria-expanded="row.__treeNode?.hasChildren ? row.__treeNode?.isExpanded : undefined"
			:aria-level="(row.__treeNode?.depth || 0) + 1"
			tabindex="0"
			@keydown.enter.prevent="onNodeClick(row)"
			@keydown.space.prevent="row.__treeNode?.hasChildren ? toggleNode(row.__treeNode?.id) : onNodeClick(row)"
		)
			.node-content
				// Toggle
				.tree-toggle(
					v-if="row.__treeNode?.hasChildren" 
					@click="toggleNode(row.__treeNode?.id)"
					:class="{ expanded: row.__treeNode?.isExpanded }"
					role="button"
					:aria-label="t('Toggle node')"
					tabindex="-1"
				)
					KIcon(iconname="chevron" :width="12" :height="12" :rotate="row.__treeNode?.isExpanded ? '90' : '0'")
				
				.tree-spacer(v-else)

				// Content
				.node-label(@click="onNodeClick(row)")
					.selection-control(v-if="selectable") 
						// Always show selection control if selectable (implied by usage in picker)
						// In future we might want a 'selectable' prop on row or tree
						KCheckbox(
							:modelValue="isNodeSelected(row)"
							@update:modelValue="onNodeClick(row)"
							@click.stop
						)

					slot(name="item" :node="row.__treeNode" :data="row")
						slot(name="default" :node="row.__treeNode" :data="row")
							// Default content
							.default-item
								KIcon(v-if="iconField && row[iconField]" :iconname="row[iconField]" :width="16" :height="16")
								span {{ row[labelField] }}

</template>

<script lang="ts" setup>
import { computed, type Ref } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const { t } = useKatluxI18n()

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
.KTree {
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
			background-color: var(--border-color-light);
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
				background-color: var(--neutral-300);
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
			cursor: pointer;
		}
	}
}
</style>
