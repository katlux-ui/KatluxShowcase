import { ref, computed, watch, unref, type PropType } from 'vue'
import { ADataProvider } from '@katlux/providers'
import type { IKDatatableAction, ITreeNode, ITreeDataProvider, TTreeRow, IDataFilter } from '@katlux/providers'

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
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: any[]
	filter?: IDataFilter | null
	expandedNodes?: Set<string | number> | (string | number)[]
	virtualScroll?: boolean
	itemHeight?: number | ((row: any, index: number) => number)
	viewportHeight?: number
	buffer?: number
}

export type KTreeViewEmits = {
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:unselectedRows', value: any[]): void
	(e: 'update:filter', value: IDataFilter | null): void
	(e: 'update:expandedNodes', value: any): void
	(e: 'node-toggle', nodeId: string | number): void
}

export const KTreeViewDefaultProps = {
	filter: {
		type: null as any,
		default: undefined,
	},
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
	selectAllScope: {
		type: String as PropType<'page' | 'dataset'>,
		default: undefined
	},
	unselectedRows: {
		type: Array as PropType<any[]>,
		default: () => []
	},
	virtualScroll: {
		type: Boolean,
		default: false
	},
	itemHeight: {
		type: [Number, Function] as PropType<number | ((row: any, index: number) => number)>,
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
import { getTreeBranchRows, getTreeAncestorIds } from '../../composables/useVirtualDataset'

export function useKTreeViewLogic(props: KTreeViewProps, emit?: KTreeViewEmits) {
	const { pageData } = useDataProvider(() => props.dataProvider)
	const selectedRows = ref<any[]>(props.selectedRows || [])
	const selectAll = ref(props.selectAll || false)
	const unselectedRows = ref<any[]>(props.unselectedRows || [])

	const rawScope = unref(props.selectAllScope)
	if (props.virtualScroll && rawScope === 'page') {
		console.warn('[KTreeView] virtualScroll is enabled with selectAllScope="page". Overriding selectAllScope to "dataset" because page-scoped selection is incompatible with virtual scrolling.')
	}

	const effectiveSelectAllScope = computed<'page' | 'dataset'>(() => {
		if (props.virtualScroll) {
			return 'dataset'
		}
		return props.selectAllScope || 'page'
	})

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

	watch(() => props.unselectedRows, (newVal) => {
		if (newVal !== undefined && newVal !== unselectedRows.value) {
			unselectedRows.value = newVal
		}
	})

	watch(selectedRows, (newVal) => {
		emit?.('update:selectedRows', newVal || [])
	})

	watch(selectAll, (newVal) => {
		emit?.('update:selectAll', newVal)
	})

	watch(unselectedRows, (newVal) => {
		emit?.('update:unselectedRows', newVal || [])
	})

	watch(effectiveSelectAllScope, (newVal) => {
		emit?.('update:selectAllScope', newVal)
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

	const idKey = props.idKey || 'id'
	const getRowKey = (r: any) => r?.[idKey] ?? r?.id ?? r?._id ?? r

	// Selection management
	const toggleRowSelection = (row: any) => {
		const rowKey = getRowKey(row)
		const branchRows = getTreeBranchRows(row, props.dataProvider, visibleRows.value, idKey)
		const branchIdSet = new Set<any>([row, rowKey, ...branchRows.map(getRowKey)])

		if (effectiveSelectAllScope.value === 'dataset' && selectAll.value) {
			const isExcluded = unselectedRows.value.some(r => getRowKey(r) === rowKey)
			if (isExcluded) {
				unselectedRows.value = unselectedRows.value.filter(r => !branchIdSet.has(getRowKey(r)))
			} else {
				const existing = new Set(unselectedRows.value.map(getRowKey))
				const toAdd = branchRows.filter(b => !existing.has(getRowKey(b)))
				unselectedRows.value = [...unselectedRows.value, ...toAdd]
			}
			return
		}

		const isSelected = selectedRows.value.some(r => getRowKey(r) === rowKey)
		if (isSelected) {
			for (const ancId of getTreeAncestorIds(row, props.dataProvider, visibleRows.value, idKey)) {
				branchIdSet.add(ancId)
			}
			selectedRows.value = selectedRows.value.filter(r => !branchIdSet.has(getRowKey(r)))
		} else {
			const existing = new Set(selectedRows.value.map(getRowKey))
			const toAdd = branchRows.filter(b => !existing.has(getRowKey(b)))
			selectedRows.value = [...selectedRows.value, ...toAdd]
		}
	}

	const toggleSelectAll = () => {
		if (effectiveSelectAllScope.value === 'dataset') {
			if (selectAll.value) {
				selectAll.value = false
				unselectedRows.value = []
				selectedRows.value = []
			} else {
				selectAll.value = true
				unselectedRows.value = []
				selectedRows.value = []
			}
			return
		}

		selectAll.value = !selectAll.value
		if (selectAll.value) {
			const seen = new Set<any>()
			const allSelected: any[] = []
			for (const r of visibleRows.value) {
				for (const item of getTreeBranchRows(r, props.dataProvider, visibleRows.value, idKey)) {
					const k = getRowKey(item)
					if (!seen.has(k)) {
						seen.add(k)
						allSelected.push(item)
					}
				}
			}
			selectedRows.value = allSelected
		} else {
			selectedRows.value = []
		}
	}

	// Check if row is selected
	const isRowSelected = (row: any): boolean => {
		const rowKey = getRowKey(row)
		if (effectiveSelectAllScope.value === 'dataset' && selectAll.value) {
			return !unselectedRows.value.some(r => getRowKey(r) === rowKey)
		}
		return selectedRows.value.some(r => getRowKey(r) === rowKey)
	}

	// Show checkboxes if bulk actions exist
	const showCheckboxes = computed(() => {
		return props.bulkActions && props.bulkActions.length > 0
	})

	const expandedNodes = computed<Set<string | number>>(() => {
		const rawExpanded = props.dataProvider?.expandedNodes
		if (!rawExpanded) return new Set<string | number>()
		return 'value' in (rawExpanded as any) ? (rawExpanded as any).value : rawExpanded
	})

	return {
		visibleRows,
		expandedNodes,
		selectedRows,
		selectAll,
		selectAllScope: effectiveSelectAllScope,
		unselectedRows,
		showCheckboxes,
		toggleNode,
		toggleRowSelection,
		toggleSelectAll,
		isRowSelected,
	}
}
