import { computed, ref, defineProps } from 'vue'
import { ADataProvider } from '@nui/providers/services/DataProvider/ADataProvider'

// Note: We use any for DataProvider because interfaces are complex here and we rely on known structure of TreeProviders
export interface UITreeProps {
	dataProvider: ADataProvider
	labelField?: string
	iconField?: string
	disabled?: boolean
}

export const UITreeDefaultProps = {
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
}

// Interface for DataProvider with Tree capabilities (duplicating from UITreeView for now or we could move to shared types)
interface ITreeDataProvider {
	pageData: import('vue').Ref<any[]>
	toggleNode(id: string | number): void
	expandedNodes: import('vue').Ref<Set<string | number>>
}

export function useUITreeLogic(props: UITreeProps) {

	const visibleRows = computed(() => {
		return props.dataProvider.pageData.value || []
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
