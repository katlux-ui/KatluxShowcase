import { ref, computed, watch } from 'vue'
import { ADataProvider } from '@nui/providers/services/DataProvider/ADataProvider'
import type { IUIDatatableAction } from '@nui/providers/services/types'

export interface ITreeViewColumn {
	field: string
	header: string
	component?: string
	componentProps?: any
	width?: string
}



export interface IRowAction {
	label: string
	action: (row: any) => void
	icon?: string
}

export interface UITreeViewProps {
	dataProvider: ADataProvider
	columns: ITreeViewColumn[]
	treeColumnIndex: number
	parentKey: string
	idKey: string
	bulkActions?: IUIDatatableAction[]
	rowActions?: IRowAction[]
	expandedByDefault?: boolean
}

export const UITreeViewDefaultProps = {
	dataProvider: {
		type: Object,
		required: true,
	},
	columns: {
		type: Array,
		required: true,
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
		type: Array,
		default: () => [],
	},
	rowActions: {
		type: Array,
		default: () => [],
	},
}

interface ITreeNode {
	data: any
	id: string | number
	parentId: string | number | null
	depth: number
	hasChildren: boolean
	isExpanded: boolean
}

export function useUITreeViewLogic(props: UITreeViewProps) {
	const expandedNodes = ref<Set<string | number>>(new Set())
	const selectedRows = ref<any[]>([])
	const selectAll = ref(false)

	// Build tree structure from flat data
	const treeNodes = computed<ITreeNode[]>(() => {
		// Use allData to get ALL items, not just current page - tree handles its own visibility
		const allData = (props.dataProvider as any)?.allData?.value || props.dataProvider?.pageData?.value || []
		const nodeMap = new Map<string | number, ITreeNode>()
		const childrenMap = new Map<string | number, any[]>()

		// First pass: create nodes and map children
		allData.forEach((item: any) => {
			const id = item[props.idKey]
			const parentId = item[props.parentKey] || null

			nodeMap.set(id, {
				data: item,
				id,
				parentId,
				depth: 0,
				hasChildren: false,
				isExpanded: props.expandedByDefault ? !expandedNodes.value.has(id) : expandedNodes.value.has(id),
			})

			// Track children
			if (parentId !== null) {
				if (!childrenMap.has(parentId)) {
					childrenMap.set(parentId, [])
				}
				childrenMap.get(parentId)!.push(item)
			}
		})

		// Second pass: set hasChildren and calculate depth
		const calculateDepth = (nodeId: string | number, depth: number = 0): void => {
			const node = nodeMap.get(nodeId)
			if (!node) return

			node.depth = depth
			const children = childrenMap.get(nodeId)
			if (children && children.length > 0) {
				node.hasChildren = true
				children.forEach((child: any) => {
					calculateDepth(child[props.idKey], depth + 1)
				})
			}
		}

		// Calculate depths for root nodes
		nodeMap.forEach((node) => {
			if (node.parentId === null) {
				calculateDepth(node.id, 0)
			}
		})

		return Array.from(nodeMap.values())
	})

	// Get visible rows based on expansion state
	const visibleRows = computed<ITreeNode[]>(() => {
		const result: ITreeNode[] = []
		const nodes = treeNodes.value
		const nodeMap = new Map(nodes.map(n => [n.id, n]))

		// Helper to check if node should be visible
		const isNodeVisible = (node: ITreeNode): boolean => {
			if (node.parentId === null) return true

			let current = node
			while (current.parentId !== null) {
				const parent = nodeMap.get(current.parentId)
				if (!parent || !parent.isExpanded) return false
				current = parent
			}
			return true
		}

		// Filter visible nodes
		nodes.forEach(node => {
			if (isNodeVisible(node)) {
				result.push(node)
			}
		})

		// Sort by tree order
		result.sort((a, b) => {
			// Sort by path (parent -> child order)
			const getPath = (node: ITreeNode): string[] => {
				const path: string[] = []
				let current = node
				while (current) {
					path.unshift(String(current.id))
					if (current.parentId === null) break
					current = nodeMap.get(current.parentId)!
				}
				return path
			}

			const pathA = getPath(a).join('/')
			const pathB = getPath(b).join('/')
			return pathA.localeCompare(pathB)
		})

		return result
	})

	console.log('TreeView visibleRows count:', visibleRows.value.length)

	// Toggle node expansion
	const toggleNode = (nodeId: string | number) => {
		if (expandedNodes.value.has(nodeId)) {
			expandedNodes.value.delete(nodeId)
		} else {
			expandedNodes.value.add(nodeId)
		}
		// Trigger reactivity
		expandedNodes.value = new Set(expandedNodes.value)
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
			selectedRows.value = visibleRows.value.map(n => n.data)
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
