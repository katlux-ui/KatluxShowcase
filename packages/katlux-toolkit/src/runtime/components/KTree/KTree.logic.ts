import { computed, ref, watch, type PropType } from 'vue'
import { EDataFilterOperator, type ADataProvider, type ITreeDataProvider, type TDataRow, type TTreeRow } from '@katlux/providers'
import type { ITreeProviderCompat, KTreeProps, KTreeEmits } from '@katlux/toolkit/types'
import { useDataProvider } from '../../composables/useDataProvider'

export type { KTreeProps, KTreeEmits } from '@katlux/toolkit/types'

function resolveExpandedNodesSet(raw: unknown): Set<string | number> {
	if (!raw) return new Set<string | number>()
	const resolved = typeof raw === 'object' && 'value' in raw
		? (raw as { value?: unknown }).value
		: raw
	if (resolved instanceof Set) return resolved as Set<string | number>
	if (Array.isArray(resolved)) return new Set(resolved as Array<string | number>)
	return new Set<string | number>()
}

export const KTreeDefaultProps = {
	dataProvider: {
		type: Object as PropType<ADataProvider & Partial<ITreeDataProvider>>,
		required: true,
	},
	labelField: {
		type: String,
		default: 'name',
	},
	iconField: {
		type: String,
		default: 'icon',
	},
	idKey: {
		type: String,
		default: 'id',
	},
	disabled: {
		type: Boolean,
		default: false,
	},
	multiSelect: {
		type: Boolean,
		default: false,
	},
	isNodeSelected: {
		type: Function as PropType<(node: TDataRow) => boolean>,
		default: () => false,
	},
	selectable: {
		type: Boolean,
		default: false,
	},
	searchtext: {
		type: String,
		default: '',
	},
	modelValue: {
		type: [Object, Array, String, Number] as PropType<KTreeProps['modelValue']>,
		default: null,
	},
	selectedNode: {
		type: [Object, Array, String, Number] as PropType<KTreeProps['selectedNode']>,
		default: null,
	},
	expandedNodes: {
		type: [Object, Array] as PropType<Set<string | number> | (string | number)[]>,
		default: undefined,
	},
	virtualScroll: {
		type: Boolean,
		default: false,
	},
	itemHeight: {
		type: [Number, Function] as PropType<number | ((node: TDataRow, index: number) => number)>,
		default: 32,
	},
	viewportHeight: {
		type: Number,
		default: 400,
	},
	buffer: {
		type: Number,
		default: 5,
	},
	loading: {
		type: Boolean,
		default: undefined,
	}
}

export function useKTreeLogic(props: KTreeProps, emit?: KTreeEmits) {
	const { pageData, setFilter, loading: dpLoading, initialLoad: dpInitialLoad } = useDataProvider(() => props.dataProvider)

	const isLoading = computed(() => {
		if (typeof props.loading === 'boolean') {
			return props.loading
		}
		return Boolean(dpLoading.value || dpInitialLoad.value)
	})

	const visibleRows = computed<TTreeRow[]>(() => (pageData.value as TTreeRow[]) || [])

	let isFirstSearchRun = true
	watch(() => props.searchtext, (newVal) => {
		const filterObj = newVal ? {
			operator: EDataFilterOperator.In,
			field: { [props.labelField || 'name']: newVal },
			active: true
		} : null

		const dp = props.dataProvider as unknown as ITreeProviderCompat | undefined
		if (typeof dp?.setFilter === 'function') {
			dp.setFilter(filterObj, true)
		} else {
			setFilter(filterObj, true)
		}

		if (!isFirstSearchRun && newVal !== undefined) {
			emit?.('update:searchtext', newVal)
		}
		isFirstSearchRun = false
	}, { immediate: true })

	const syncProviderExpanded = (nodes: Set<string | number>) => {
		const dp = props.dataProvider as unknown as ITreeProviderCompat | undefined
		if (dp) {
			if (typeof dp.setExpandedNodes === 'function') {
				dp.setExpandedNodes(nodes)
			} else {
				dp.expandedNodes = nodes
				if (typeof dp.clearVisibleCache === 'function') {
					dp.clearVisibleCache()
				}
				if (typeof dp.updatePageData === 'function') {
					dp.updatePageData()
				}
				if (dp.isEncryptionEnabled && typeof dp.loadPageData === 'function') {
					dp.loadPageData()
				} else if (typeof dp.notify === 'function') {
					dp.notify()
				}
			}
		}
	}

	const rawExpanded = props.dataProvider?.expandedNodes
	const expandedNodes = ref<Set<string | number>>(
		props.expandedNodes
			? (props.expandedNodes instanceof Set ? props.expandedNodes : new Set(props.expandedNodes))
			: resolveExpandedNodesSet(rawExpanded)
	)

	if (props.expandedNodes) {
		syncProviderExpanded(expandedNodes.value)
	}

	watch(() => props.expandedNodes, (val) => {
		if (val !== undefined) {
			const setVal = val instanceof Set ? val : new Set(val)
			expandedNodes.value = setVal
			syncProviderExpanded(setVal)
		}
	}, { deep: true })

	watch(() => props.dataProvider, (newDp) => {
		if (props.expandedNodes !== undefined) {
			syncProviderExpanded(expandedNodes.value)
		} else {
			expandedNodes.value = resolveExpandedNodesSet(newDp?.expandedNodes)
		}
		if (props.searchtext) {
			const filterObj = {
				operator: EDataFilterOperator.In,
				field: { [props.labelField || 'name']: props.searchtext },
				active: true
			}
			const dp = newDp as unknown as ITreeProviderCompat | undefined
			if (typeof dp?.setFilter === 'function') {
				dp.setFilter(filterObj, true)
			} else {
				setFilter(filterObj, true)
			}
		}
	})

	const toggleNode = (nodeId: string | number) => {
		if (props.disabled) return

		if (typeof props.dataProvider?.toggleNode === 'function') {
			props.dataProvider.toggleNode(nodeId)
			expandedNodes.value = new Set(resolveExpandedNodesSet(props.dataProvider.expandedNodes))
		} else {
			if (expandedNodes.value.has(nodeId)) {
				expandedNodes.value.delete(nodeId)
			} else {
				expandedNodes.value.add(nodeId)
			}
		}

		const emitted = Array.isArray(props.expandedNodes)
			? Array.from(expandedNodes.value)
			: expandedNodes.value

		emit?.('node-toggle', nodeId)
		emit?.('update:expandedNodes', emitted)
	}

	const selectNode = (node: unknown) => {
		if (props.disabled) return
		emit?.('update:modelValue', node)
		emit?.('update:selectedNode', node)
		emit?.('select', node)
		emit?.('node-click', node)
	}

	return {
		visibleRows,
		expandedNodes,
		toggleNode,
		selectNode,
		loading: isLoading
	}
}
