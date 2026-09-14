import { ref, computed, watch, type PropType } from 'vue'
import { ADataProvider } from '@katlux/providers'
import type { IKDatatableAction, ITreeNode } from '@katlux/providers'

export interface ITreeViewColumn {
	field: string
	header: string
	component?: string
	componentProps?: any
	width?: string
}



export interface KTreeViewProps {
	dataProvider: ADataProvider
	columns: ITreeViewColumn[]
	treeColumnIndex: number
	parentKey: string
	idKey: string
	bulkActions?: IKDatatableAction[]
	rowActions?: IKDatatableAction[]
	expandedByDefault?: boolean
	headerSlots?: Record<string, any>
	cellSlots?: Record<string, any>
	selectedRows?: any[]
	selectAll?: boolean
}

export type KTreeViewEmits = {
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
}

export const KTreeViewDefaultProps = {
	dataProvider: {
		type: Object as PropType<ADataProvider>,
		required: true as const,
	},
	columns: {
		type: Array as PropType<ITreeViewColumn[]>,
		required: true as const,
	},
	treeColumnIndex: {
		type: Number,
		default: 0,
	},
	parentKey: {
		type: String,
		default: 'parentId',
	},
	idKey: {
		type: String,
		default: 'id',
	},
	expandedByDefault: {
		type: Boolean,
		default: false,
	},
	bulkActions: {
		type: Array as PropType<IKDatatableAction[]>,
		default: () => [],
	},
	rowActions: {
		type: Array as PropType<IKDatatableAction[]>,
		default: () => [],
	},
	headerSlots: {
		type: Object as PropType<Record<string, any>>,
		default: null,
	},
	cellSlots: {
		type: Object as PropType<Record<string, any>>,
		default: () => ({})
	},
	selectedRows: {
		type: Array as PropType<any[]>,
		default: () => []
	},
	selectAll: {
		type: Boolean,
		default: false
	}
}



// Interface for DataProvider with Tree capabilities
interface ITreeDataProvider {
	pageData: import('vue').Ref<any[]>
	toggleNode(id: string | number): void
	expandedNodes: import('vue').Ref<Set<string | number>>
	selectAll?: () => void
}

import { useDataProvider } from '../../composables/useDataProvider'

export function useKTreeViewLogic(props: KTreeViewProps) {
	const { pageData } = useDataProvider(props.dataProvider)
	const selectedRows = ref<any[]>(props.selectedRows || [])
	const selectAll = ref(props.selectAll || false)

	watch(() => props.selectedRows, (newVal) => {
		if (newVal !== undefined && newVal !== selectedRows.value) {
			selectedRows.value = newVal
		}
	})

	watch(() => props.selectAll, (newVal) => {
		if (newVal !== undefined && newVal !== selectAll.value) {
			selectAll.value = newVal
		}
	})

	// In the new architecture, the DataProvider manages the tree structure and visibility.
	// visibleRows is simply the current pageData from the provider.
	const visibleRows = computed(() => {
		return pageData.value || []
	})

	// Toggle node expansion via provider
	const toggleNode = (nodeId: string | number) => {
		if (typeof (props.dataProvider as any).toggleNode === 'function') {
			(props.dataProvider as any).toggleNode(nodeId)
		} else {
			console.warn('DataProvider does not support toggleNode')
		}
	}

	// Selection management
	const toggleRowSelection = (row: any) => {
		const index = selectedRows.value.findIndex(r => r[props.idKey] === row[props.idKey])
		if (index > -1) {
			selectedRows.value.splice(index, 1)
		} else {
			selectedRows.value.push(row)
		}
	}

	const toggleSelectAll = () => {
		selectAll.value = !selectAll.value
		if (selectAll.value) {
			selectedRows.value = visibleRows.value.map((n: any) => n)
		} else {
			selectedRows.value = []
		}
	}

	// Check if row is selected
	const isRowSelected = (row: any): boolean => {
		return selectedRows.value.some(r => r[props.idKey] === row[props.idKey])
	}

	// Show checkboxes if bulk actions exist
	const showCheckboxes = computed(() => {
		return props.bulkActions && props.bulkActions.length > 0
	})

	return {
		visibleRows,
		expandedNodes: (props.dataProvider as any).expandedNodes || ref(new Set()),
		selectedRows,
		selectAll,
		showCheckboxes,
		toggleNode,
		toggleRowSelection,
		toggleSelectAll,
		isRowSelected,
	}
}
