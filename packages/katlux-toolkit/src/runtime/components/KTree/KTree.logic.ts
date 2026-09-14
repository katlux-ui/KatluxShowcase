import { computed, ref, defineProps, watch, type PropType } from 'vue'
import { ADataProvider, EDataFilterOperator, type ITreeDataProvider, type TTreeRow } from '@katlux/providers'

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
}

import { useDataProvider } from '../../composables/useDataProvider'

export function useKTreeLogic(props: KTreeProps) {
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
	})

	const toggleNode = (nodeId: string | number) => {
		if (props.disabled) return

		if (typeof props.dataProvider?.toggleNode === 'function') {
			props.dataProvider.toggleNode(nodeId)
		} else {
			console.warn('DataProvider does not support toggleNode')
		}
	}

	const rawExpanded = props.dataProvider?.expandedNodes
	const expandedNodes = rawExpanded
		? ('value' in (rawExpanded as any) ? (rawExpanded as any) : ref(rawExpanded))
		: ref(new Set<string | number>())

	return {
		visibleRows,
		expandedNodes,
		toggleNode,
	}
}
