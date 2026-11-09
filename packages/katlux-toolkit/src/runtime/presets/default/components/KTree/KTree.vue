<template lang="pug">
.KTree(
	ref="treeRootRef"
	role="tree" 
	:aria-label="t('Hierarchical Tree')"
	:class="{ 'is-virtual-scroll': props.virtualScroll }"
)
	KLoader(:loading="isLoading" overlay)
	//- Virtual scrolling mode: flat list with aria-level, aria-setsize, aria-posinset (no double tab stop)
	.k-tree-virtual-container(
		v-if="props.virtualScroll"
		ref="containerRef"
		:style="containerCssVars"
		@scroll.passive="onScroll"
	)
		.k-virtual-spacer.is-top(aria-hidden="true")
		.tree-list
			.tree-node(
				v-for="(row, idx) in displayRows"
				:key="getNodeKey(row, startIndex + idx)"
				:data-node-id="getNodeKey(row, startIndex + idx)"
				:class="{ 'has-children': (row.__treeNode?.hasChildren || row.hasChildren), 'is-selected': isSelected(row) }"
				:style="{ '--tree-depth': (row.__treeNode?.depth ?? row.depth ?? 0) }"
				role="treeitem"
				:aria-expanded="(row.__treeNode?.hasChildren || row.hasChildren) ? (row.__treeNode?.isExpanded ?? row.isExpanded) : undefined"
				:aria-level="((row.__treeNode?.depth ?? row.depth ?? 0) + 1)"
				:aria-setsize="getNodeSetSize(row)"
				:aria-posinset="getNodePosInSet(row)"
				:aria-selected="isSelected(row)"
				:tabindex="isNodeFocused(row, startIndex + idx) ? 0 : -1"
				@focus="onNodeFocus(row, getNodeKey(row, startIndex + idx))"
				@keydown="handleKeyDown($event, row)"
			)
				.node-content
					// Toggle
					.tree-toggle(
						v-if="(row.__treeNode?.hasChildren || row.hasChildren)" 
						@click.stop="toggleNode(getNodeKey(row))"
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
								:modelValue="isSelected(row)"
								@update:modelValue="onNodeClick(row)"
								@click.stop
							)

						slot(name="node" :node="row.__treeNode || row" :data="row")
							slot(name="item" :node="row.__treeNode || row" :data="row")
								slot(name="default" :node="row.__treeNode || row" :data="row")
									.default-item
										KIcon(v-if="iconField && row[iconField]" :iconname="row[iconField]" :width="16" :height="16")
										span {{ row[labelField] }}
		.k-virtual-spacer.is-bottom(aria-hidden="true")

	//- Traditional standard tree list: hierarchical with role="group" wrapping child nodes
	.tree-list(v-else)
		KTreeNodeItem(
			v-for="rootNode in visibleTree"
			:key="rootNode.key"
			:node="rootNode"
			:labelField="labelField"
			:iconField="iconField"
			:selectable="selectable"
			:focusedNodeId="effectiveFocusedNodeId"
			:isSelected="isSelected"
			@focus="onNodeFocus"
			@click="onNodeClick"
			@toggle="toggleNode"
			@keydown="handleKeyDown"
		)
			template(v-for="(_, slot) in $slots" #[slot]="scope")
				slot(:name="slot" v-bind="scope")
</template>

<script lang="ts" setup>
import { ref, computed, watch, nextTick } from 'vue'
import type { TTreeRow } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useVirtualScroll } from '#toolkit/composables/useVirtualScroll'
import { useDataProvider } from '#toolkit/composables/useDataProvider'
import KTreeNodeItem, { type ITreeRenderNode } from './KTreeNodeItem.vue'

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
		modelValue?: any
		selectedNode?: any
		virtualScroll?: boolean
		itemHeight?: number | ((node: any, index: number) => number)
		viewportHeight?: number
		buffer?: number
		loading?: boolean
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
		loading: undefined,
	}
)

const emit = defineEmits<{
	(e: 'select', row: TTreeRow): void
}>()

function toggleNode(id: string | number) {
	props.toggleNode(id)
}

function onNodeClick(row: TTreeRow) {
	if (!props.disabled) {
		emit('select', row)
	}
}

const isSelected = (row: TTreeRow): boolean => {
	if (typeof props.isNodeSelected === 'function' && props.isNodeSelected(row)) {
		return true
	}
	const node = row.__treeNode || row
	const id = row[props.idKey] ?? row.id ?? node.id
	const target = props.selectedNode || props.modelValue
	if (target) {
		if (target === row || target === node) return true
		if (typeof target === 'object' && (target.id === id || target[props.idKey] === id)) return true
		if (target === id) return true
	}
	return false
}

const { loading: dpLoading, initialLoad: dpInitialLoad, stateVersion: dpStateVersion } = useDataProvider(() => props.dataProvider)

const isLoading = computed(() => {
	if (typeof props.loading === 'boolean') {
		return props.loading
	}
	if (props.dataProvider) {
		return Boolean(dpLoading.value || dpInitialLoad.value)
	}
	return false
})

// Virtual scrolling data source
const treeRows = computed<TTreeRow[]>(() => {
	const _ver = dpStateVersion?.value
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
	scrollToIndex,
	containerCssVars
} = useVirtualScroll({
	items: treeRows,
	itemHeight: computed(() => (typeof props.itemHeight === 'function' ? props.itemHeight : (props.itemHeight || 32))),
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

watch(
	[startIndex, endIndex, () => props.virtualScroll],
	([start, end, isVirt]) => {
		if (!isVirt) return
		const dp = props.dataProvider as any
		if (!dp) return
		if (typeof dp.resolveRangeRows === 'function') {
			dp.resolveRangeRows(start, end)
		} else if (typeof dp.getWindowRows === 'function') {
			dp.getWindowRows(start, end)
		}
	},
	{ immediate: true }
)

const displayRows = computed(() => {
	if (props.virtualScroll) {
		const dp = props.dataProvider as any
		return visibleItems.value.map((r: any) => {
			if (dp && dp.isEncryptionEnabled && typeof dp._decryptedNodeMap?.get === 'function') {
				const id = r?.[props.idKey] ?? r?.id ?? r?.__treeNode?.id
				const dec = dp._decryptedNodeMap.get(id)
				if (dec) {
					return {
						...r,
						...dec,
						data: { ...(r.data || {}), ...dec }
					}
				}
			}
			return r
		})
	}
	return props.visibleRows || []
})

// Build hierarchical structure for non-virtual WAI-ARIA role="group" nesting
function buildVisibleTree(rows: TTreeRow[]): ITreeRenderNode[] {
	const rootNodes: ITreeRenderNode[] = []
	const stack: { depth: number; node: ITreeRenderNode }[] = []

	for (const row of rows) {
		const depth = row.__treeNode?.depth ?? row.depth ?? 0
		const key = getNodeKey(row)
		const renderNode: ITreeRenderNode = { key, row, children: [] }

		while (stack.length > 0 && stack[stack.length - 1].depth >= depth) {
			stack.pop()
		}

		if (stack.length === 0) {
			rootNodes.push(renderNode)
		} else {
			stack[stack.length - 1].node.children.push(renderNode)
		}

		stack.push({ depth, node: renderNode })
	}

	return rootNodes
}

const visibleTree = computed(() => {
	return buildVisibleTree(props.visibleRows || [])
})

// Precalculate sibling setsize and posinset for virtual WAI-ARIA compliance
const nodeSiblingMeta = computed(() => {
	const rows = props.virtualScroll ? treeRows.value : (props.visibleRows || [])
	const groups = new Map<string | number | null, (string | number)[]>()
	for (const r of rows) {
		const pid = r.__treeNode?.parentId ?? r.parentId ?? null
		const id = r[props.idKey] ?? r.id ?? r.__treeNode?.id
		if (!groups.has(pid)) {
			groups.set(pid, [])
		}
		groups.get(pid)!.push(id)
	}

	const meta = new Map<string | number, { posInSet: number; setSize: number }>()
	for (const [, ids] of groups) {
		const setSize = ids.length
		ids.forEach((id, idx) => {
			meta.set(id, { posInSet: idx + 1, setSize })
		})
	}
	return meta
})

const getNodeSetSize = (row: TTreeRow): number => {
	const id = row[props.idKey] ?? row.id ?? row.__treeNode?.id
	return nodeSiblingMeta.value.get(id)?.setSize ?? 1
}

const getNodePosInSet = (row: TTreeRow): number => {
	const id = row[props.idKey] ?? row.id ?? row.__treeNode?.id
	return nodeSiblingMeta.value.get(id)?.posInSet ?? 1
}

const focusedNodeId = ref<string | number | null>(null)

const getNodeKey = (row: TTreeRow, idx?: number): string | number => {
	return row[props.idKey] ?? row.id ?? row.__treeNode?.id ?? (idx !== undefined ? idx : 0)
}

const effectiveFocusedNodeId = computed<string | number | null>(() => {
	if (focusedNodeId.value !== null) return focusedNodeId.value
	const visibleList = props.virtualScroll ? treeRows.value : (props.visibleRows || [])
	if (visibleList.length > 0) {
		return getNodeKey(visibleList[0], 0)
	}
	return null
})

const isNodeFocused = (row: TTreeRow, idx?: number): boolean => {
	const key = getNodeKey(row, idx)
	return effectiveFocusedNodeId.value === key
}

const onNodeFocus = (row: TTreeRow, key?: string | number) => {
	focusedNodeId.value = key ?? getNodeKey(row)
}

const treeRootRef = ref<HTMLElement | null>(null)

const setFocusToNode = (row: TTreeRow, idx?: number) => {
	const key = getNodeKey(row, idx)
	focusedNodeId.value = key
	if (props.virtualScroll && idx !== undefined) {
		const itemH = typeof props.itemHeight === 'number' && props.itemHeight > 0
			? props.itemHeight
			: (typeof props.itemHeight === 'function' ? props.itemHeight(row, idx) : 32)
		const vpH = props.viewportHeight || 400
		const targetTop = idx * itemH
		if (containerRef.value) {
			const currentScroll = containerRef.value.scrollTop
			if (targetTop < currentScroll) {
				scrollToIndex(idx)
			} else if (targetTop + itemH > currentScroll + vpH) {
				const offset = Math.max(0, vpH - itemH)
				scrollToIndex(idx, 'auto', offset)
			}
		}
	}
	nextTick(() => {
		const root = containerRef.value || treeRootRef.value
		if (!root) return
		const targetEl = root.querySelector<HTMLElement>(`.tree-node[data-node-id="${key}"]`)
			|| root.querySelector<HTMLElement>(`.tree-node[tabindex="0"]`)
		targetEl?.focus()
	})
}

const handleKeyDown = (e: KeyboardEvent, row: TTreeRow) => {
	e.stopPropagation()
	const visibleList = props.virtualScroll ? treeRows.value : (props.visibleRows || [])
	if (visibleList.length === 0) return

	const currentKey = getNodeKey(row)
	const currentIdx = visibleList.findIndex(r => getNodeKey(r) === currentKey)
	const currentRow = currentIdx !== -1 ? visibleList[currentIdx] : row

	const k = e.key
	const isDown = k === 'ArrowDown' || k === 'down' || k === 'Down'
	const isUp = k === 'ArrowUp' || k === 'up' || k === 'Up'
	const isRight = k === 'ArrowRight' || k === 'right' || k === 'Right'
	const isLeft = k === 'ArrowLeft' || k === 'left' || k === 'Left'
	const isHome = k === 'Home' || k === 'home'
	const isEnd = k === 'End' || k === 'end'
	const isEnter = k === 'Enter' || k === 'enter'
	const isSpace = k === ' ' || k === 'Space' || k === 'space'

	if (isDown) {
		e.preventDefault()
		if (currentIdx < visibleList.length - 1) {
			setFocusToNode(visibleList[currentIdx + 1], currentIdx + 1)
		}
	} else if (isUp) {
		e.preventDefault()
		if (currentIdx > 0) {
			setFocusToNode(visibleList[currentIdx - 1], currentIdx - 1)
		}
	} else if (isRight) {
		e.preventDefault()
		const hasChildren = Boolean(currentRow.__treeNode?.hasChildren ?? currentRow.hasChildren)
		const isExpanded = Boolean(currentRow.__treeNode?.isExpanded ?? currentRow.isExpanded)
		if (hasChildren) {
			if (!isExpanded) {
				toggleNode(getNodeKey(currentRow))
			} else if (currentIdx < visibleList.length - 1) {
				setFocusToNode(visibleList[currentIdx + 1], currentIdx + 1)
			}
		}
	} else if (isLeft) {
		e.preventDefault()
		const hasChildren = Boolean(currentRow.__treeNode?.hasChildren ?? currentRow.hasChildren)
		const isExpanded = Boolean(currentRow.__treeNode?.isExpanded ?? currentRow.isExpanded)
		if (hasChildren && isExpanded) {
			toggleNode(getNodeKey(currentRow))
		} else {
			const parentId = currentRow.__treeNode?.parentId ?? currentRow.parentId
			if (parentId !== null && parentId !== undefined) {
				const parentIdx = visibleList.findIndex(r => getNodeKey(r) === parentId)
				if (parentIdx !== -1) {
					setFocusToNode(visibleList[parentIdx], parentIdx)
				}
			}
		}
	} else if (isHome) {
		e.preventDefault()
		if (visibleList.length > 0) {
			if (props.virtualScroll) scrollToIndex(0)
			setFocusToNode(visibleList[0], 0)
		}
	} else if (isEnd) {
		e.preventDefault()
		if (visibleList.length > 0) {
			const lastIdx = visibleList.length - 1
			if (props.virtualScroll) scrollToIndex(lastIdx)
			setFocusToNode(visibleList[lastIdx], lastIdx)
		}
	} else if (isEnter) {
		e.preventDefault()
		onNodeClick(currentRow)
	} else if (isSpace) {
		e.preventDefault()
		const hasChildren = Boolean(currentRow.__treeNode?.hasChildren ?? currentRow.hasChildren)
		if (hasChildren) {
			toggleNode(getNodeKey(currentRow))
		} else {
			onNodeClick(currentRow)
		}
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
	}
}
</style>
