import { computed, ref, watch, type PropType } from 'vue'
import { ADataProvider, EDataFilterOperator, type ITreeDataProvider, type TTreeRow } from '@katlux/providers'
import { useDataProvider } from '../../composables/useDataProvider'

export interface KTreeProps {
	dataProvider: ADataProvider & Partial<ITreeDataProvider>
	labelField?: string
	iconField?: string
	idKey?: string
	disabled?: boolean
	multiSelect?: boolean
	isNodeSelected?: (node: any) => boolean
	selectable?: boolean
	searchtext?: string
	modelValue?: any
	selectedNode?: any
	expandedNodes?: Set<string | number> | (string | number)[]
	virtualScroll?: boolean
	itemHeight?: number | ((node: any, index: number) => number)
	viewportHeight?: number
	buffer?: number
	loading?: boolean
}

export type KTreeEmits = {
	(e: 'update:searchtext', val: string): void
	(e: 'update:modelValue', val: any): void
	(e: 'update:selectedNode', val: any): void
	(e: 'update:expandedNodes', val: Set<string | number> | (string | number)[]): void
	(e: 'select', node: any): void
	(e: 'node-click', node: any): void
	(e: 'node-toggle', nodeId: string | number): void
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
		type: Function as PropType<(node: any) => boolean>,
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
		type: [Object, String, Number] as PropType<any>,
		default: null,
	},
	selectedNode: {
		type: [Object, String, Number] as PropType<any>,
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
		type: [Number, Function] as PropType<number | ((node: any, index: number) => number)>,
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

		if (typeof (props.dataProvider as any)?.setFilter === 'function') {
			(props.dataProvider as any).setFilter(filterObj, true)
		} else {
			setFilter(filterObj, true)
		}

		if (!isFirstSearchRun && newVal !== undefined) {
			emit?.('update:searchtext', newVal)
		}
		isFirstSearchRun = false
	}, { immediate: true })

	const syncProviderExpanded = (nodes: Set<string | number>) => {
		if (props.dataProvider) {
			if (typeof (props.dataProvider as any).setExpandedNodes === 'function') {
				(props.dataProvider as any).setExpandedNodes(nodes)
			} else {
				props.dataProvider.expandedNodes = nodes
				if (typeof (props.dataProvider as any).clearVisibleCache === 'function') {
					(props.dataProvider as any).clearVisibleCache()
				}
				if (typeof (props.dataProvider as any).updatePageData === 'function') {
					(props.dataProvider as any).updatePageData()
				}
				if ((props.dataProvider as any).isEncryptionEnabled && typeof (props.dataProvider as any).loadPageData === 'function') {
					(props.dataProvider as any).loadPageData()
				} else if (typeof (props.dataProvider as any).notify === 'function') {
					(props.dataProvider as any).notify()
				}
			}
		}
	}

	const rawExpanded = props.dataProvider?.expandedNodes
	const expandedNodes = ref<Set<string | number>>(
		props.expandedNodes
			? (props.expandedNodes instanceof Set ? props.expandedNodes : new Set(props.expandedNodes))
			: (rawExpanded
				? ('value' in (rawExpanded as any) ? (rawExpanded as any).value : rawExpanded)
				: new Set<string | number>())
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
			const nextRaw = newDp?.expandedNodes
			expandedNodes.value = nextRaw
				? ('value' in (nextRaw as any) ? (nextRaw as any).value : nextRaw)
				: new Set<string | number>()
		}
		if (props.searchtext) {
			const filterObj = {
				operator: EDataFilterOperator.In,
				field: { [props.labelField || 'name']: props.searchtext },
				active: true
			}
			if (typeof (newDp as any)?.setFilter === 'function') {
				(newDp as any).setFilter(filterObj, true)
			} else {
				setFilter(filterObj, true)
			}
		}
	})

	const toggleNode = (nodeId: string | number) => {
		if (props.disabled) return

		if (typeof props.dataProvider?.toggleNode === 'function') {
			props.dataProvider.toggleNode(nodeId)
			const raw = props.dataProvider.expandedNodes
			const current = raw ? ('value' in (raw as any) ? (raw as any).value : raw) : []
			expandedNodes.value = new Set(current)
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

	const selectNode = (node: any) => {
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
