import { ref, computed, watch, type PropType } from 'vue'
import { ADataProvider } from '@katlux/providers'
import type { IKDatatableAction, ITreeNode, ITreeDataProvider, TTreeRow } from '@katlux/providers'

export interface ITreeViewColumn {
	field: string
	header: string
	component?: string
	componentProps?: any
	width?: string
}

export interface KTreeViewProps {
	dataProvider: ADataProvider & Partial<ITreeDataProvider>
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
	expandedNodes?: Set<string | number> | (string | number)[]
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
}

export type KTreeViewEmits = {
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:expandedNodes', value: any): void
	(e: 'node-toggle', nodeId: string | number): void
}

export const KTreeViewDefaultProps = {
	dataProvider: {
		type: Object as PropType<ADataProvider & Partial<ITreeDataProvider>>,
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
	},
	virtualScroll: {
		type: Boolean,
		default: false
	},
	itemHeight: {
		type: Number,
		default: 40
	},
	viewportHeight: {
		type: Number,
		default: 500
	},
	buffer: {
		type: Number,
		default: 5
	}
}



import { useDataProvider } from '../../composables/useDataProvider'

export function useKTreeViewLogic(props: KTreeViewProps, emit?: KTreeViewEmits) {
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
	const visibleRows = computed<TTreeRow[]>(() => {
		return (pageData.value as TTreeRow[]) || []
	})

	// Toggle node expansion via provider
	const toggleNode = (nodeId: string | number) => {
		if (typeof props.dataProvider?.toggleNode === 'function') {
			props.dataProvider.toggleNode(nodeId)
		} else {
			console.warn('DataProvider does not support toggleNode')
		}
		const currentExpanded = props.dataProvider?.expandedNodes
		const exp = currentExpanded ? ('value' in (currentExpanded as any) ? (currentExpanded as any).value : currentExpanded) : undefined
		emit?.('node-toggle', nodeId)
		if (exp !== undefined) {
			emit?.('update:expandedNodes', exp)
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

	const rawExpanded = props.dataProvider?.expandedNodes
	const expandedNodes = rawExpanded
		? ('value' in (rawExpanded as any) ? (rawExpanded as any) : ref(rawExpanded))
		: ref(new Set<string | number>())

	return {
		visibleRows,
		expandedNodes,
		selectedRows,
		selectAll,
		showCheckboxes,
		toggleNode,
		toggleRowSelection,
		toggleSelectAll,
		isRowSelected,
	}
}
