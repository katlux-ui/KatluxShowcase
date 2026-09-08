import { CFlatClientDataProvider } from './CFlatClientDataProvider'
import { filterData } from '../utils/filterLogic'
import { CompatRef, makeCompatArray } from '../utils/compatRef'
import type {
	TDataRow,
	ITreeNode,
	ITreeNodeStatic,
	TreePaginationMode,
	ITreeDataProviderOptions
} from '../types'

export class CTreeClientDataProvider extends CFlatClientDataProvider {
	// Tree configuration
	parentKey: string = 'parentId'
	override idKey: string = 'id'
	expandedByDefault: boolean = false
	paginateBy: TreePaginationMode = 'all'

	// Tree state: set of currently expanded node IDs
	expandedNodes: CompatRef<Set<string | number>>

	// Internal: static tree structure (only rebuilds when allData changes)
	private _staticNodesCache: (ITreeNodeStatic[] & { value: ITreeNodeStatic[] }) | null = null
	private _nodeMapCache: { value: Map<string | number, ITreeNodeStatic> } | null = null
	private _sortedNodeIdsCache: ((string | number)[] & { value: (string | number)[] }) | null = null

	private get _staticNodes() {
		if (!this._staticNodesCache) {
			this._staticNodesCache = makeCompatArray(this.buildStaticNodes())
		}
		return this._staticNodesCache
	}

	private get _nodeMap() {
		if (!this._nodeMapCache) {
			this._nodeMapCache = { value: new Map(this._staticNodes.map(n => [n.id, n])) }
		}
		return this._nodeMapCache
	}

	private get _sortedNodeIds() {
		if (!this._sortedNodeIdsCache) {
			this._sortedNodeIdsCache = makeCompatArray(this.computeSortedIds())
		}
		return this._sortedNodeIdsCache
	}

	private invalidateStaticCache() {
		this._staticNodesCache = null
		this._nodeMapCache = null
		this._sortedNodeIdsCache = null
	}

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		this.allData.setOnChange(() => {
			this.invalidateStaticCache()
			this.updatePageData()
		})
		this.expandedNodes = new CompatRef<Set<string | number>>(new Set(), () => {
			this.updatePageData()
		})
		if (options?.parentKey) this.parentKey = options.parentKey
		if (options?.idKey) this.idKey = options.idKey
		if (options?.expandedByDefault) this.expandedByDefault = options.expandedByDefault
		if (options?.paginateBy) this.paginateBy = options.paginateBy

		// Initialize expansion state if data already present
		if (this.expandedByDefault && this.allData.length > 0) {
			const parentIds = this._staticNodes.filter(n => n.hasChildren).map(n => n.id)
			this.expandedNodes.value = new Set(parentIds)
		}

		this.updatePageData()
	}

	override setData(data: TDataRow[]) {
		this.invalidateStaticCache()
		this.allData.value = [...data]
		if (this.expandedByDefault) {
			const parentIds = this._staticNodes.value.filter(n => n.hasChildren).map(n => n.id)
			this.expandedNodes.value = new Set(parentIds)
		} else {
			this.expandedNodes.value = new Set()
		}
		this.loadPageData()
	}

	private buildStaticNodes(): ITreeNodeStatic[] {
		const allData = this.allData.value || []
		const nodeMap = new Map<string | number, ITreeNodeStatic>()
		const childrenMap = new Map<string | number, (string | number)[]>()

		// First pass: create nodes
		allData.forEach((item: TDataRow) => {
			const id = item[this.idKey]
			const parentId = item[this.parentKey] != null ? item[this.parentKey] : null

			nodeMap.set(id, {
				data: item,
				id,
				parentId,
				depth: 0,
				hasChildren: false,
			})
		})

		// Build initial children map
		nodeMap.forEach((node) => {
			if (node.parentId !== null && nodeMap.has(node.parentId)) {
				if (!childrenMap.has(node.parentId)) {
					childrenMap.set(node.parentId, [])
				}
				childrenMap.get(node.parentId)!.push(node.id)
			}
		})

		// Break cycles and calculate depth safely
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
				if (activePath.has(childId)) {
					// Cycle detected: back-edge to ancestor! Break this edge
					continue
				}
				validChildIds.push(childId)
				traverse(childId, depth + 1)
			}

			childrenMap.set(nodeId, validChildIds)
			node.hasChildren = validChildIds.length > 0
			activePath.delete(nodeId)
		}

		// 1. Traverse from legitimate roots (parentId === null) and orphan roots (!nodeMap.has(parentId))
		nodeMap.forEach((node) => {
			if (node.parentId === null || !nodeMap.has(node.parentId)) {
				node.parentId = null // Normalize orphan to root
				traverse(node.id, 0)
			}
		})

		// 2. Any remaining nodes belong to isolated cycles without external roots
		nodeMap.forEach((node) => {
			if (!visited.has(node.id)) {
				// Break cycle here by making this node a root
				node.parentId = null
				traverse(node.id, 0)
			}
		})

		return Array.from(nodeMap.values())
	}

	// Pre-compute sorted order once (only when data changes)
	private computeSortedIds(): (string | number)[] {
		const nodes = this._staticNodes.value
		const sortedIds: (string | number)[] = []
		const childrenMap = new Map<string | number, ITreeNodeStatic[]>()

		nodes.forEach(n => {
			if (n.parentId !== null) {
				if (!childrenMap.has(n.parentId)) {
					childrenMap.set(n.parentId, [])
				}
				childrenMap.get(n.parentId)!.push(n)
			}
		})

		const collect = (node: ITreeNodeStatic) => {
			sortedIds.push(node.id)
			const children = childrenMap.get(node.id) || []
			for (const child of children) {
				collect(child)
			}
		}

		const roots = nodes.filter(n => n.parentId === null)
		roots.forEach(root => collect(root))

		// In case any node was disconnected, guarantee all IDs are included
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

	// Fast visibility check and page data update
	private updatePageData(): void {
		const nodeMap = this._nodeMap.value
		const sortedIds = this._sortedNodeIds.value
		const visibleNodes: ITreeNode[] = []

		if (this.filter.value && this.filter.value.active) {
			// FILTER LOGIC
			const { results: filtered, expandedNodes: expandedResults } = filterData(
				this._staticNodes.value,
				this.filter.value,
				{
					treeOptions: {
						idKey: this.idKey,
						parentKey: this.parentKey
					}
				}
			)

			const expandedSet = expandedResults || new Set()
			for (const node of (filtered as ITreeNodeStatic[])) {
				visibleNodes.push({
					...node,
					isExpanded: expandedSet.has(node.id)
				})
			}
		} else {
			// STANDARD TREE VISIBILITY LOGIC
			for (const id of sortedIds) {
				const staticNode = nodeMap.get(id)
				if (!staticNode) continue

				if (this.isNodeVisible(staticNode, nodeMap)) {
					visibleNodes.push({
						...staticNode,
						isExpanded: this.expandedNodes.value.has(id)
					})
				}
			}
		}

		// Apply pagination
		const paginatedNodes = this.paginateNodes(visibleNodes)

		// Update pageData for KDatatable
		this.pageData.value = paginatedNodes.map(node => ({
			...node.data,
			__treeNode: node
		}))
		if (this.allData.value.length > 0) {
			this.initialLoad.value = false
		}
	}

	private isNodeVisible(node: ITreeNodeStatic, nodeMap: Map<string | number, ITreeNodeStatic>): boolean {
		if (node.parentId === null || !nodeMap.has(node.parentId)) return true

		const visited = new Set<string | number>([node.id])
		let currentId: string | number | null = node.parentId

		while (currentId !== null) {
			if (visited.has(currentId)) {
				// Cycle detected: prevent infinite loop and allow cycle head to be visible
				return true
			}
			visited.add(currentId)

			const parent = nodeMap.get(currentId)
			if (!parent) return true

			const parentExpanded = this.expandedNodes.value.has(currentId)
			if (!parentExpanded) return false

			currentId = (parent.parentId !== null && nodeMap.has(parent.parentId)) ? parent.parentId : null
		}
		return true
	}

	private paginateNodes(visible: ITreeNode[]): ITreeNode[] {
		const pageSize = this.pageSize.value
		const currentPage = this.currentPage.value

		if (pageSize <= 0) {
			this.rowCount.value = visible.length
			return visible
		}

		if (this.paginateBy === 'root') {
			const nodeMap = this._nodeMap.value
			const rootNodes = visible.filter(n => n.parentId === null || !nodeMap.has(n.parentId))
			const startIndex = (currentPage - 1) * pageSize
			const endIndex = startIndex + pageSize
			const paginatedRoots = rootNodes.slice(startIndex, endIndex)
			const paginatedRootIds = new Set(paginatedRoots.map(n => n.id))

			const visibleMap = new Map(visible.map(n => [n.id, n]))
			const getRootId = (node: ITreeNode): string | number => {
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

			const result = visible.filter(node => paginatedRootIds.has(getRootId(node)))
			this.rowCount.value = rootNodes.length
			return result
		} else {
			const startIndex = (currentPage - 1) * pageSize
			const endIndex = startIndex + pageSize
			this.rowCount.value = visible.length
			return visible.slice(startIndex, endIndex)
		}
	}

	override async loadPageData(): Promise<void> {
		this.loading.value = true
		this.error.value = null
		try {
			this.updatePageData()
		} catch (err) {
			this.error.value = err
			console.warn('[Katlux Providers] CTreeClientDataProvider loadPageData error', err)
		} finally {
			this.loading.value = false
			this.initialLoad.value = false
			this.notify()
		}
	}

	// Public API
	get treeNodes(): ITreeNode[] {
		return this._staticNodes.value.map(node => ({
			...node,
			isExpanded: this.expandedNodes.value.has(node.id)
		}))
	}

	get visibleRows(): ITreeNode[] {
		const nodeMap = this._nodeMap.value
		const sortedIds = this._sortedNodeIds.value
		const visibleNodes: ITreeNode[] = []

		for (const id of sortedIds) {
			const staticNode = nodeMap.get(id)
			if (!staticNode) continue

			if (this.isNodeVisible(staticNode, nodeMap)) {
				visibleNodes.push({
					...staticNode,
					isExpanded: this.expandedNodes.value.has(id)
				})
			}
		}

		return this.paginateNodes(visibleNodes)
	}

	toggleNode(nodeId: string | number): void {
		if (this.expandedNodes.value.has(nodeId)) {
			this.expandedNodes.value.delete(nodeId)
		} else {
			this.expandedNodes.value.add(nodeId)
		}
		this.expandedNodes.value = new Set(this.expandedNodes.value)
	}

	expand(nodeId: string | number): void {
		this.expandedNodes.value.add(nodeId)
		this.expandedNodes.value = new Set(this.expandedNodes.value)
	}

	collapse(nodeId: string | number): void {
		this.expandedNodes.value.delete(nodeId)
		this.expandedNodes.value = new Set(this.expandedNodes.value)
	}

	expandAll(): void {
		const allIds = this._staticNodes.value.filter(n => n.hasChildren).map(n => n.id)
		this.expandedNodes.value = new Set(allIds)
	}

	collapseAll(): void {
		this.expandedNodes.value = new Set()
	}

	getNode(nodeId: string | number): ITreeNode | undefined {
		const staticNode = this._nodeMap.value.get(nodeId)
		if (!staticNode) return undefined
		return {
			...staticNode,
			isExpanded: this.expandedNodes.value.has(nodeId)
		}
	}

	getChildren(nodeId: string | number): ITreeNode[] {
		return this.treeNodes.filter(n => n.parentId === nodeId)
	}

	getParent(nodeId: string | number): ITreeNode | undefined {
		const node = this.getNode(nodeId)
		if (!node || node.parentId === null) return undefined
		return this.getNode(node.parentId)
	}
}
