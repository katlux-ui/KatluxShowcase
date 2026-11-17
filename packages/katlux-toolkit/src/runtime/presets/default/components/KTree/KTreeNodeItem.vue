<template lang="pug">
.tree-node(
	ref="nodeRef"
	:data-node-id="node.key"
	:class="{ 'has-children': hasChildren, 'is-selected': isSelected(node.row) }"
	:style="{ '--tree-depth': node.row.__treeNode?.depth ?? node.row.depth ?? 0 }"
	role="treeitem"
	:aria-expanded="hasChildren ? isExpanded : undefined"
	:aria-level="((node.row.__treeNode?.depth ?? node.row.depth ?? 0) + 1)"
	:aria-selected="isSelected(node.row)"
	:tabindex="isFocused ? 0 : -1"
	@focus="$emit('focus', node.row, node.key)"
	@keydown.stop="$emit('keydown', $event, node.row)"
)
	.node-content
		// Toggle
		.tree-toggle(
			v-if="hasChildren"
			@click.stop="$emit('toggle', node.row.__treeNode?.id ?? node.row.id)"
			:class="{ expanded: isExpanded }"
			role="button"
			:aria-label="t('Toggle node')"
			tabindex="-1"
		)
			KIcon(iconname="chevron" :width="12" :height="12" :rotate="isExpanded ? '90' : '0'")

		.tree-spacer(v-else)

		// Content
		.node-label(@click="$emit('click', node.row)")
			.selection-control(v-if="selectable")
				KCheckbox(
					:modelValue="isSelected(node.row)"
					@update:modelValue="$emit('click', node.row)"
					@click.stop
				)

			slot(name="node" :node="node.row.__treeNode || node.row" :data="node.row")
				slot(name="item" :node="node.row.__treeNode || node.row" :data="node.row")
					slot(name="default" :node="node.row.__treeNode || node.row" :data="node.row")
						.default-item
							KIcon(v-if="iconField && node.row[iconField]" :iconname="node.row[iconField]" :width="16" :height="16")
							span {{ node.row[labelField] }}

	.tree-node-group(v-if="node.children && node.children.length > 0" role="group")
		KTreeNodeItem(
			v-for="child in node.children"
			:key="child.key"
			:node="child"
			:labelField="labelField"
			:iconField="iconField"
			:selectable="selectable"
			:focusedNodeId="focusedNodeId"
			:focusRequestId="focusRequestId"
			:isSelected="isSelected"
			@focus="(row, key) => $emit('focus', row, key)"
			@click="row => $emit('click', row)"
			@toggle="id => $emit('toggle', id)"
			@keydown="(e, row) => $emit('keydown', e, row)"
		)
			template(v-for="(_, slot) in $slots" #[slot]="scope")
				slot(:name="slot" v-bind="scope")
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import type { TTreeRow } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

export interface ITreeRenderNode {
	key: string | number
	row: TTreeRow
	children: ITreeRenderNode[]
}

const { t } = useKatluxI18n()
const nodeRef = ref<{ focus?: () => void } | null>(null)

const props = defineProps<{
	node: ITreeRenderNode
	labelField: string
	iconField: string
	selectable: boolean
	focusedNodeId: string | number | null
	focusRequestId?: number
	isSelected: (row: TTreeRow) => boolean
}>()

defineEmits<{
	(e: 'focus', row: TTreeRow, key: string | number): void
	(e: 'click', row: TTreeRow): void
	(e: 'toggle', id: string | number): void
	(e: 'keydown', event: KeyboardEvent, row: TTreeRow): void
}>()

const hasChildren = computed(() => {
	return Boolean(props.node.row.__treeNode?.hasChildren ?? props.node.row.hasChildren)
})

const isExpanded = computed(() => {
	return Boolean(props.node.row.__treeNode?.isExpanded ?? props.node.row.isExpanded)
})

const isFocused = computed(() => {
	return String(props.focusedNodeId) === String(props.node.key)
})

watch(() => props.focusRequestId, (reqId, prevReqId) => {
	if (reqId && reqId !== prevReqId && isFocused.value) {
		nodeRef.value?.focus?.()
	}
})
</script>

<style lang="scss" scoped>
.tree-node {
	display: flex;
	flex-direction: column;
	width: 100%;
	transition: background-color 0.2s;

	&:focus-visible {
		outline: 2px solid var(--primary-color, #3b82f6);
		outline-offset: -2px;
	}

	.node-content {
		display: flex;
		align-items: center;
		padding: 4px 8px 4px calc(8px + var(--tree-depth, 0) * var(--tree-indent, 20px));
		min-height: 32px;
		width: 100%;
		gap: 4px;
		cursor: pointer;

		&:hover {
			background-color: var(--border-color-light, rgba(0, 0, 0, 0.04));
		}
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
			background-color: var(--neutral-300, #e2e8f0);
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

	.tree-node-group {
		display: flex;
		flex-direction: column;
		width: 100%;
	}
}
</style>
