import { computed, ref, defineProps, watch, type PropType } from 'vue'
import { ADataProvider } from '@katlux/providers/services/DataProvider/ADataProvider.ts'
import { EDataFilterOperator } from '@katlux/providers/services/types.ts'

// Note: We use any for DataProvider because interfaces are complex here and we rely on known structure of TreeProviders
export interface KTreeProps {
	dataProvider: ADataProvider
	labelField?: string
	iconField?: string
	disabled?: boolean
	multiSelect?: boolean
	isNodeSelected?: (node: any) => boolean
	selectable?: boolean
	searchtext?: string
}

export const KTreeDefaultProps = {
	dataProvider: {
		type: Object,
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

// Interface for DataProvider with Tree capabilities (duplicating from KTreeView for now or we could move to shared types)
interface ITreeDataProvider {
	pageData: import('vue').Ref<any[]>
	toggleNode(id: string | number): void
	expandedNodes: import('vue').Ref<Set<string | number>>
}

export function useUITreeLogic(props: KTreeProps) {

	const visibleRows = computed(() => {
		return props.dataProvider.pageData.value || []
	})

	watch(() => props.searchtext, (newVal) => {
		if (newVal) {
			props.dataProvider.filter.value = {
				operator: EDataFilterOperator.In,
				field: { [props.labelField || 'name']: newVal },
				active: true
			}
		} else {
			props.dataProvider.filter.value = null
		}
	})

	const toggleNode = (nodeId: string | number) => {
		if (props.disabled) return

		if (typeof (props.dataProvider as any).toggleNode === 'function') {
			(props.dataProvider as any).toggleNode(nodeId)
		} else {
			console.warn('DataProvider does not support toggleNode')
		}
	}

	return {
		visibleRows,
		expandedNodes: (props.dataProvider as any).expandedNodes || ref(new Set()),
		toggleNode,
	}
}
