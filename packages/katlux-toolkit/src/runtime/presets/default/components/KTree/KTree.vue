<template lang="pug">
.KTree(
	ref="treeRootRef"
	role="tree" 
	:aria-label="t('Hierarchical Tree')"
	:class="{ 'is-virtual-scroll': props.virtualScroll }"
)
	KLoader(:loading="isLoading" overlay)
	//- Virtual scrolling mode
	.k-tree-virtual-container(
		v-if="props.virtualScroll"
		ref="containerRef"
		tabindex="0"
		role="region"
		:style="containerCssVars"
		@scroll.passive="onScroll"
		@keydown.down.prevent="onKeyDownDown"
		@keydown.up.prevent="onKeyDownUp"
	)
		.k-virtual-spacer.is-top(aria-hidden="true")
		.tree-list
			.tree-node(
				v-for="(row, idx) in displayRows"
				:key="row[idKey] || row.id || (startIndex + idx)"
				:class="{ 'has-children': (row.__treeNode?.hasChildren || row.hasChildren) }"
				:style="{ '--tree-depth': (row.__treeNode?.depth ?? row.depth ?? 0) }"
				role="treeitem"
				:aria-expanded="(row.__treeNode?.hasChildren || row.hasChildren) ? (row.__treeNode?.isExpanded ?? row.isExpanded) : undefined"
				:aria-level="((row.__treeNode?.depth ?? row.depth ?? 0) + 1)"
				:tabindex="isNodeFocused(row, idx) ? 0 : -1"
				@focus="onNodeFocus(row, idx)"
				@keydown.enter.prevent="onNodeClick(row)"
				@keydown.space.prevent="(row.__treeNode?.hasChildren || row.hasChildren) ? toggleNode(row.__treeNode?.id ?? row.id) : onNodeClick(row)"
				@keydown.down.prevent="focusNextNode(idx)"
				@keydown.up.prevent="focusPrevNode(idx)"
			)
				.node-content
					// Toggle
					.tree-toggle(
						v-if="(row.__treeNode?.hasChildren || row.hasChildren)" 
						@click="toggleNode(row.__treeNode?.id ?? row.id)"
						:class="{ expanded: (row.__treeNode?.isExpanded ?? row.isExpanded) }"
						role="button"
						:aria-label="t('Toggle node')"
						tabindex="-1"
					)
						KIcon(iconname="chevron" :width="12" :height="12" :rotate="(row.__treeNode?.isExpanded ?? row.isExpanded) ? '90' : '0'")
					
					.tree-spacer(v-else)

					// Content
					.node-label(@click="onNodeClick(row)")
						.selection-control(v-if="selectable") 
							KCheckbox(
								:modelValue="isNodeSelected(row)"
								@update:modelValue="onNodeClick(row)"
								@click.stop
							)

						slot(name="item" :node="row.__treeNode || row" :data="row")
							slot(name="default" :node="row.__treeNode || row" :data="row")
								.default-item
									KIcon(v-if="iconField && row[iconField]" :iconname="row[iconField]" :width="16" :height="16")
									span {{ row[labelField] }}
		.k-virtual-spacer.is-bottom(aria-hidden="true")

	//- Traditional standard tree list
	.tree-list(v-else)
		.tree-node(
			v-for="(row, idx) in visibleRows"
			:key="row[idKey] || row.id"
			:class="{ 'has-children': row.__treeNode?.hasChildren }"
			:style="{ '--tree-depth': row.__treeNode?.depth || 0 }"
			role="treeitem"
			:aria-expanded="row.__treeNode?.hasChildren ? row.__treeNode?.isExpanded : undefined"
			:aria-level="(row.__treeNode?.depth || 0) + 1"
			:tabindex="isNodeFocused(row, idx) ? 0 : -1"
			@focus="onNodeFocus(row, idx)"
			@keydown.enter.prevent="onNodeClick(row)"
			@keydown.space.prevent="row.__treeNode?.hasChildren && row.__treeNode?.id !== undefined ? toggleNode(row.__treeNode.id) : onNodeClick(row)"
			@keydown.down.prevent="focusNextNode(idx)"
			@keydown.up.prevent="focusPrevNode(idx)"
		)
			.node-content
				// Toggle
				.tree-toggle(
					v-if="row.__treeNode?.hasChildren && row.__treeNode?.id !== undefined" 
					@click="toggleNode(row.__treeNode.id)"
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
						KCheckbox(
							:modelValue="isNodeSelected(row)"
							@update:modelValue="onNodeClick(row)"
							@click.stop
						)

					slot(name="item" :node="row.__treeNode" :data="row")
						slot(name="default" :node="row.__treeNode" :data="row")
							.default-item
								KIcon(v-if="iconField && row[iconField]" :iconname="row[iconField]" :width="16" :height="16")
								span {{ row[labelField] }}

</template>

<script lang="ts" setup>
import { ref, computed, watch, nextTick, isRef, type Ref } from 'vue'
import type { TTreeRow } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useVirtualScroll } from '#toolkit/composables/useVirtualScroll'

const { t } = useKatluxI18n()

const props = withDefaults(
	defineProps<{
		visibleRows: TTreeRow[]
		expandedNodes: Set<string | number>
		labelField?: string
		iconField?: string
		idKey?: string
		disabled?: boolean
		multiSelect?: boolean
		isNodeSelected?: (node: any) => boolean
		toggleNode: (id: string | number) => void
		selectNode?: (node: any) => void
		selectable?: boolean
		dataProvider?: any
		searchtext?: string
		virtualScroll?: boolean
		itemHeight?: number
		viewportHeight?: number
		buffer?: number
	}>(),
	{
		labelField: 'name',
		iconField: 'icon',
		idKey: 'id',
		disabled: false,
		multiSelect: false,
		selectable: false,
		isNodeSelected: () => false,
		searchtext: '',
		virtualScroll: false,
		itemHeight: 32,
		viewportHeight: 400,
		buffer: 5,
	}
)

const emit = defineEmits<{
	(e: 'select', row: TTreeRow): void
	(e: 'node-toggle', id: string | number): void
}>()

function toggleNode(id: string | number) {
	props.toggleNode(id)
	emit('node-toggle', id)
}

function onNodeClick(row: TTreeRow) {
	if (!props.disabled) {
		props.selectNode?.(row)
		emit('select', row)
	}
}

const isLoading = computed(() => {
	const l = props.dataProvider?.loading
	const init = props.dataProvider?.initialLoad
	const loadingVal = isRef(l) ? l.value : (l?.value ?? l ?? false)
	const initVal = isRef(init) ? init.value : (init?.value ?? init ?? false)
	return Boolean(loadingVal || initVal)
})

// Virtual scrolling data source
const treeRows = computed<TTreeRow[]>(() => {
	const _search = props.searchtext
	const currentVisible = props.visibleRows || []
	const dp = props.dataProvider as any
	if (props.virtualScroll) {
		if (Array.isArray(dp?.allVisibleRows)) return dp.allVisibleRows
		if (Array.isArray(dp?.allVisibleRows?.value)) return dp.allVisibleRows.value
		if (Array.isArray(dp?.allVisibleNodes)) return dp.allVisibleNodes
		if (Array.isArray(dp?.allVisibleNodes?.value)) return dp.allVisibleNodes.value
		if (Array.isArray(dp?.visibleRows)) return dp.visibleRows
		if (Array.isArray(dp?.visibleRows?.value)) return dp.visibleRows.value
	}
	return currentVisible
})

const {
	visibleItems,
	startIndex,
	endIndex,
	topSpacerHeight,
	bottomSpacerHeight,
	containerRef,
	onScroll,
	containerCssVars
} = useVirtualScroll({
	items: treeRows,
	itemHeight: props.itemHeight || 32,
	containerHeight: computed(() => props.viewportHeight || 400),
	buffer: props.buffer ?? 5,
	virtualScroll: computed(() => !!props.virtualScroll),
	onThresholdReach: () => {
		const dp = props.dataProvider as any
		if (typeof dp?.loadMore === 'function') {
			dp.loadMore()
		}
	}
})

const displayRows = computed(() => {
	if (props.virtualScroll) {
		return visibleItems.value
	}
	return props.visibleRows || []
})

const focusedNodeId = ref<string | number | null>(null)

const getNodeKey = (row: TTreeRow, idx: number): string | number => {
	return row[props.idKey] ?? row.id ?? row.__treeNode?.id ?? idx
}

const isNodeFocused = (row: TTreeRow, idx: number): boolean => {
	const key = getNodeKey(row, idx)
	if (focusedNodeId.value === null) {
		return idx === 0
	}
	return focusedNodeId.value === key
}

const onNodeFocus = (row: TTreeRow, idx: number) => {
	focusedNodeId.value = getNodeKey(row, idx)
}

const treeRootRef = ref<HTMLElement | null>(null)

const focusNextNode = (currentIdx: number) => {
	const rows = props.virtualScroll ? displayRows.value : (props.visibleRows || [])
	if (currentIdx < rows.length - 1) {
		const nextRow = rows[currentIdx + 1]
		focusedNodeId.value = getNodeKey(nextRow, currentIdx + 1)
		nextTick(() => {
			const activeEl = (treeRootRef.value || containerRef.value)?.querySelector<HTMLElement>(`.tree-node[tabindex="0"]`)
			activeEl?.focus()
		})
	}
	onKeyDownDown()
}

const focusPrevNode = (currentIdx: number) => {
	const rows = props.virtualScroll ? displayRows.value : (props.visibleRows || [])
	if (currentIdx > 0) {
		const prevRow = rows[currentIdx - 1]
		focusedNodeId.value = getNodeKey(prevRow, currentIdx - 1)
		nextTick(() => {
			const activeEl = (treeRootRef.value || containerRef.value)?.querySelector<HTMLElement>(`.tree-node[tabindex="0"]`)
			activeEl?.focus()
		})
	}
	onKeyDownUp()
}

const onKeyDownDown = () => {
	if (containerRef.value) {
		containerRef.value.scrollTop += (props.itemHeight || 32)
	}
}

const onKeyDownUp = () => {
	if (containerRef.value) {
		containerRef.value.scrollTop = Math.max(0, containerRef.value.scrollTop - (props.itemHeight || 32))
	}
}

watch(() => props.searchtext, () => {
	if (containerRef.value) {
		containerRef.value.scrollTop = 0
	}
})
</script>

<style lang="scss" scoped>
.KTree {
	width: 100%;
	position: relative;
	
	.k-tree-virtual-container {
		overflow-y: auto;
		max-height: var(--virtual-container-height, 400px);
		position: relative;
		width: 100%;

		&:focus-visible {
			outline: 2px solid var(--primary-color, #3b82f6);
			outline-offset: -2px;
		}

		.k-virtual-spacer {
			width: 100%;
			flex-shrink: 0;

			&.is-top {
				height: var(--virtual-spacer-top, 0px);
			}

			&.is-bottom {
				height: var(--virtual-spacer-bottom, 0px);
			}
		}
	}

	.tree-list {
		display: flex;
		flex-direction: column;
	}
	
	.tree-node {
		display: flex;
		align-items: center;
		padding: 4px 8px 4px calc(8px + var(--tree-depth, 0) * var(--tree-indent, 20px));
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

