import type { IDataSort, ITreeNode, ITreeNodeStatic, TDataRow, TRangeBucketConfig, TreePaginationMode } from '../../types'
import { sortData } from '../../utils/sortLogic'

/**
 * Builds cycle-safe static tree nodes with normalized orphan roots and computed depths.
 */
export function buildStaticTreeNodes<TRow = TDataRow>(
	allData: TRow[],
	idKey: string,
	parentKey: string
): ITreeNodeStatic<TRow>[] {
	const nodeMap = new Map<string | number, ITreeNodeStatic<TRow>>()
	const childrenMap = new Map<string | number, (string | number)[]>()

	for (const item of allData) {
		const record = item as Record<string, unknown>
		const id = record[idKey] as string | number
		const parentId = record[parentKey] != null ? (record[parentKey] as string | number) : null
		nodeMap.set(id, {
			data: item,
			id,
			parentId,
			depth: 0,
			hasChildren: false,
			childIds: []
		})
	}

	nodeMap.forEach((node) => {
		if (node.parentId !== null && nodeMap.has(node.parentId)) {
			if (!childrenMap.has(node.parentId)) {
				childrenMap.set(node.parentId, [])
			}
			childrenMap.get(node.parentId)!.push(node.id)
		}
	})

	const visited = new Set<string | number>()
	const activePath = new Set<string | number>()

	const traverse = (nodeId: string | number, depth: number) => {
		visited.add(nodeId)
		activePath.add(nodeId)
		const node = nodeMap.get(nodeId)
		if (!node) return

		node.depth = depth
		const childIds = childrenMap.get(nodeId) || []
		const validChildIds: (string | number)[] = []

		for (const childId of childIds) {
			if (activePath.has(childId)) continue
			validChildIds.push(childId)
			traverse(childId, depth + 1)
		}

		childrenMap.set(nodeId, validChildIds)
		node.childIds = validChildIds
		node.hasChildren = validChildIds.length > 0
		activePath.delete(nodeId)
	}

	nodeMap.forEach((node) => {
		if (node.parentId === null || !nodeMap.has(node.parentId)) {
			node.parentId = null
			traverse(node.id, 0)
		}
	})

	nodeMap.forEach((node) => {
		if (!visited.has(node.id)) {
			node.parentId = null
			traverse(node.id, 0)
		}
	})

	return Array.from(nodeMap.values())
}

/**
 * Computes depth-first pre-order node IDs respecting sort rules at each sibling level.
 */
export function computeSortedTreeIds<TRow = TDataRow>(
	nodes: ITreeNodeStatic<TRow>[],
	nodeMap: Map<string | number, ITreeNodeStatic<TRow>>,
	sortList: IDataSort[],
	idKey: string,
	sortOptions: {
		rangeBuckets: Record<string, TRangeBucketConfig> | undefined
		locale?: string
		resolveValue: (row: TDataRow, field: string) => unknown
	}
): (string | number)[] {
	if (nodes.length === 0) return []
	const sortedIds: (string | number)[] = []

	const sortNodes = (nodesToSort: ITreeNodeStatic<TRow>[]): ITreeNodeStatic<TRow>[] => {
		if (!sortList || sortList.length === 0) return nodesToSort
		const nodeById = new Map<string | number, ITreeNodeStatic<TRow>>()
		const nodeByData = new Map<TDataRow, ITreeNodeStatic<TRow>>()
		for (const n of nodesToSort) {
			nodeById.set(n.id, n)
			if (n.data) nodeByData.set(n.data as TDataRow, n)
		}
		const dataRows = nodesToSort.map(n => n.data as TDataRow)
		const sortedData = sortData(sortList, dataRows, sortOptions)
		const sortedNodes: ITreeNodeStatic<TRow>[] = []
		const visited = new Set<ITreeNodeStatic<TRow>>()
		for (const row of sortedData) {
			const id = row?.[idKey] ?? row?.id
			const found = ((typeof id === 'string' || typeof id === 'number') ? nodeById.get(id) : undefined) ?? nodeByData.get(row)
			if (found && !visited.has(found)) {
				sortedNodes.push(found)
				visited.add(found)
			}
		}
		for (const n of nodesToSort) {
			if (!visited.has(n)) {
				sortedNodes.push(n)
				visited.add(n)
			}
		}
		return sortedNodes
	}

	const traverse = (node: ITreeNodeStatic<TRow>) => {
		sortedIds.push(node.id)
		const childIds = node.childIds || []
		const childNodes = childIds.map(id => nodeMap.get(id)).filter(Boolean) as ITreeNodeStatic<TRow>[]
		for (const child of sortNodes(childNodes)) {
			traverse(child)
		}
	}

	const roots = nodes.filter(n => n.parentId === null)
	for (const root of sortNodes(roots)) {
		traverse(root)
	}

	if (sortedIds.length < nodes.length) {
		const included = new Set(sortedIds)
		for (const node of nodes) {
			if (!included.has(node.id)) {
				sortedIds.push(node.id)
			}
		}
	}

	return sortedIds
}

/**
 * Checks whether all ancestors of `node` are expanded, memoizing results into `visibilityCache`.
 */
export function isTreeNodeVisible<TRow>(
	node: ITreeNodeStatic<TRow>,
	nodeMap: Map<string | number, ITreeNodeStatic<TRow>>,
	expandedNodes: ReadonlySet<string | number>,
	visibilityCache?: Map<string | number, boolean>
): boolean {
	if (visibilityCache?.has(node.id)) {
		return visibilityCache.get(node.id)!
	}

	if (node.parentId === null || !nodeMap.has(node.parentId)) {
		visibilityCache?.set(node.id, true)
		return true
	}

	if (visibilityCache?.has(node.parentId)) {
		const isVisible = visibilityCache.get(node.parentId)! && expandedNodes.has(node.parentId)
		visibilityCache.set(node.id, isVisible)
		return isVisible
	}

	const visited = new Set<string | number>([node.id])
	let currentId: string | number | null = node.parentId
	let isVisible = true

	while (currentId !== null) {
		if (visited.has(currentId)) break
		visited.add(currentId)

		if (visibilityCache?.has(currentId)) {
			if (!visibilityCache.get(currentId)!) {
				isVisible = false
				break
			}
		}

		const parent = nodeMap.get(currentId)
		if (!parent) break

		if (!expandedNodes.has(currentId)) {
			isVisible = false
			break
		}

		currentId = (parent.parentId !== null && nodeMap.has(parent.parentId)) ? parent.parentId : null
	}

	visibilityCache?.set(node.id, isVisible)
	return isVisible
}

/**
 * Paginates visible tree nodes either by root subtree or flat row count.
 */
export function paginateTreeNodes<TRow>(
	visible: ITreeNode<TRow>[],
	pageSize: number,
	currentPage: number,
	paginateBy: TreePaginationMode,
	nodeMap: Map<string | number, ITreeNodeStatic<TRow>>
): { rows: ITreeNode<TRow>[]; rowCount: number } {
	if (pageSize <= 0) {
		return { rows: visible, rowCount: visible.length }
	}
	if (paginateBy === 'root') {
		const rootNodes = visible.filter(n => n.parentId === null || !nodeMap.has(n.parentId))
		const startIndex = (currentPage - 1) * pageSize
		const paginatedRoots = rootNodes.slice(startIndex, startIndex + pageSize)
		const paginatedRootIds = new Set(paginatedRoots.map(n => n.id))
		const visibleMap = new Map(visible.map(n => [n.id, n]))
		const getRootId = (node: ITreeNode<TRow>): string | number => {
			let current = node
			const seen = new Set<string | number>()
			while (current.parentId !== null && nodeMap.has(current.parentId)) {
				if (seen.has(current.id)) break
				seen.add(current.id)
				const parent = visibleMap.get(current.parentId)
				if (!parent) break
				current = parent
			}
			return current.id
		}
		return {
			rows: visible.filter(node => paginatedRootIds.has(getRootId(node))),
			rowCount: rootNodes.length
		}
	}
	const startIndex = (currentPage - 1) * pageSize
	return {
		rows: visible.slice(startIndex, startIndex + pageSize),
		rowCount: visible.length
	}
}

/**
 * Expands ancestor & descendant paths for nodes matching a tree filter while preserving sorted order.
 */
export function buildFilteredTreeHierarchy<TRow>(
	matchingIds: Set<string | number>,
	nodeMap: Map<string | number, ITreeNodeStatic<TRow>>,
	sortedIds: (string | number)[],
	expandedNodes: ReadonlySet<string | number>
): ITreeNode<TRow>[] {
	const visibleIds = new Set<string | number>()
	const filterExpanded = new Set<string | number>(expandedNodes)

	const addDescendants = (nodeId: string | number) => {
		const node = nodeMap.get(nodeId)
		if (!node || !node.childIds) return
		filterExpanded.add(nodeId)
		node.childIds.forEach(childId => {
			visibleIds.add(childId)
			addDescendants(childId)
		})
	}

	matchingIds.forEach(id => {
		visibleIds.add(id)
		addDescendants(id)
		let current = nodeMap.get(id)
		while (current) {
			visibleIds.add(current.id)
			if (current.parentId != null) {
				filterExpanded.add(current.parentId)
			}
			current = current.parentId != null ? nodeMap.get(current.parentId) : undefined
		}
	})

	return sortedIds
		.filter(id => visibleIds.has(id))
		.map(id => {
			const node = nodeMap.get(id)!
			return {
				...node,
				isExpanded: filterExpanded.has(id)
			}
		})
}

/**
 * Projects tree nodes into view rows, overlaying decrypted payloads when available.
 */
export function hydrateTreeNodeRows<TRow>(
	nodes: ITreeNode<TRow>[],
	isEncryptionEnabled: boolean,
	getDecryptedRow: (rowOrId: TRow | string | number) => TRow | undefined,
	decryptedNodeMap: Map<string | number, TRow>
): (TRow & ITreeNode<TRow> & { __treeNode: ITreeNode<TRow> })[] {
	return nodes.map(node => {
		const decrypted = isEncryptionEnabled
			? (getDecryptedRow(node.data) || decryptedNodeMap.get(node.id))
			: undefined
		const nodeData = decrypted ? { ...node.data, ...decrypted } : node.data
		return {
			...nodeData,
			...node,
			data: nodeData,
			__treeNode: node
		}
	})
}

/**
 * Reconciles retained expanded node IDs after tree data replacement.
 */
export function computeRetainedExpandedNodes<TRow>(
	staticNodes: ITreeNodeStatic<TRow>[],
	expandedNodes: ReadonlySet<string | number>,
	expandedByDefault: boolean,
	collapsedNodes?: ReadonlySet<string | number>
): Set<string | number> {
	const existingIds = new Set(staticNodes.map(n => n.id))
	const validExisting = Array.from(expandedNodes).filter(id => existingIds.has(id))
	if (!expandedByDefault) {
		return new Set(validExisting)
	}
	const parentIds = staticNodes.filter(n => n.hasChildren && !collapsedNodes?.has(n.id)).map(n => n.id)
	return new Set([...validExisting, ...parentIds])
}

/**
 * Filters `incomingRows` to only items whose IDs do not already exist in `existingData`.
 */
export function mergeUniqueTreeRows<TRow>(
	existingData: TRow[],
	incomingRows: TRow[],
	idKey: string
): TRow[] | null {
	const existingIds = new Set(
		existingData
			.map(r => (r && typeof r === 'object' ? (r as Record<string, unknown>)[idKey] : undefined))
			.filter(id => id !== undefined && id !== null)
	)
	const uniqueIncoming = existingIds.size > 0
		? incomingRows.filter((r: TRow) => {
			const id = r && typeof r === 'object' ? (r as Record<string, unknown>)[idKey] : undefined
			return id === undefined || id === null || !existingIds.has(id)
		})
		: incomingRows
	if (uniqueIncoming.length === 0) return null
	return [...existingData, ...uniqueIncoming]
}

