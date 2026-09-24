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
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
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
		type: Number,
		default: 32,
	},
	viewportHeight: {
		type: Number,
		default: 400,
	},
	buffer: {
		type: Number,
		default: 5,
	}
}

export function useKTreeLogic(props: KTreeProps, emit?: KTreeEmits) {
	const { pageData, setFilter } = useDataProvider(props.dataProvider)

	const visibleRows = computed<TTreeRow[]>(() => (pageData.value as TTreeRow[]) || [])

	watch(() => props.searchtext, (newVal) => {
		if (newVal) {
			setFilter({
				operator: EDataFilterOperator.In,
				field: { [props.labelField || 'name']: newVal },
				active: true
			})
		} else {
			setFilter(null)
		}
		if (newVal !== undefined) {
			emit?.('update:searchtext', newVal)
		}
	})

	const rawExpanded = props.dataProvider?.expandedNodes
	const expandedNodes = ref<Set<string | number>>(
		props.expandedNodes
			? (props.expandedNodes instanceof Set ? props.expandedNodes : new Set(props.expandedNodes))
			: (rawExpanded
				? ('value' in (rawExpanded as any) ? (rawExpanded as any).value : rawExpanded)
				: new Set<string | number>())
	)

	watch(() => props.expandedNodes, (val) => {
		if (val !== undefined) {
			expandedNodes.value = val instanceof Set ? val : new Set(val)
		}
	}, { deep: true })

	const toggleNode = (nodeId: string | number) => {
		if (props.disabled) return

		if (typeof props.dataProvider?.toggleNode === 'function') {
			props.dataProvider.toggleNode(nodeId)
		} else {
			if (expandedNodes.value.has(nodeId)) {
				expandedNodes.value.delete(nodeId)
			} else {
				expandedNodes.value.add(nodeId)
			}
		}

		emit?.('node-toggle', nodeId)
		emit?.('update:expandedNodes', expandedNodes.value)
	}

	const selectNode = (node: any) => {
		if (props.disabled || !props.selectable) return
		emit?.('update:modelValue', node)
		emit?.('update:selectedNode', node)
		emit?.('select', node)
		emit?.('node-click', node)
	}

	return {
		visibleRows,
		expandedNodes,
		toggleNode,
		selectNode
	}
}
