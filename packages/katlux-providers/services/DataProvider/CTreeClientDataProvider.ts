import { ADataProvider } from './ADataProvider'
import { CFlatClientDataProvider } from './CFlatClientDataProvider'
import { evaluateFilter, isEncryptedPayload } from '../utils/filterLogic'
import { sortData } from '../utils/sortLogic'
import type {
	TDataRow,
	ITreeNode,
	ITreeNodeStatic,
	TreePaginationMode,
	ITreeDataProviderOptions,
	IProviderEncryptionOptions,
	ITreeDataProvider,
	IDataFilter,
	IDataSort
} from '../types'
import { isDataEncrypted, type ISetDataChunkedOptions } from './encryptionHelpers'

export class CTreeClientDataProvider<TRow extends TDataRow = TDataRow> extends CFlatClientDataProvider<TRow> implements ITreeDataProvider<TRow> {
	// Tree configuration
	parentKey: string = 'parentId'
	override idKey: string = 'id'
	expandedByDefault: boolean = false
	paginateBy: TreePaginationMode = 'all'

	// Tree state: set of currently expanded node IDs
	expandedNodes: Set<string | number> = new Set()

	// Internal: static tree structure (only rebuilds when allData changes)
	private _staticNodesCache: ITreeNodeStatic<TRow>[] | null = null
	private _nodeMapCache: Map<string | number, ITreeNodeStatic<TRow>> | null = null
	private _sortedNodeIdsCache: (string | number)[] | null = null
	private _filteredNodesCache: ITreeNode<TRow>[] | null = null
	private _allVisibleRowsCache: (TRow & ITreeNode<TRow> & { __treeNode: ITreeNode<TRow> })[] | null = null
	protected _decryptedNodeMap: Map<string | number, TRow> = new Map()

	override clearDecryptedCache(): void {
		super.clearDecryptedCache()
		this._decryptedNodeMap.clear()
		this._sortedNodeIdsCache = null
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
	}

	override invalidateDecryptedRow(rowOrId: any): void {
		super.invalidateDecryptedRow(rowOrId)
		if (rowOrId === undefined || rowOrId === null) {
			return
		}
		if (typeof rowOrId === 'object') {
			const idKey = this.idKey || 'id'
			const rowId = rowOrId[idKey] ?? rowOrId.id ?? rowOrId._id
			this._deleteCacheIdVariants(this._decryptedNodeMap, rowId)
		} else {
			this._deleteCacheIdVariants(this._decryptedNodeMap, rowOrId)
		}
		this._sortedNodeIdsCache = null
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
	}

	protected override _assignAllData(data: TRow[], preserveDecryptedCache: boolean = false): void {
		super._assignAllData(data, preserveDecryptedCache)
		if (!preserveDecryptedCache) {
			this._decryptedNodeMap.clear()
		}
		this.invalidateStaticCache()
	}

	override get allData(): TRow[] {
		return super.allData
	}

	override set allData(data: TRow[]) {
		this._assignAllData(data, false)
	}

	invalidateStaticCache() {
		this._staticNodesCache = null
		this._nodeMapCache = null
		this._sortedNodeIdsCache = null
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
	}

	clearVisibleCache(): void {
		this._allVisibleRowsCache = null
	}

	override setFilter(filter: IDataFilter | null, immediate: boolean = false): void | Promise<void> {
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
		return super.setFilter(filter, immediate)
	}

	protected override onFilterUpdated(): void {
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
		super.onFilterUpdated()
	}

	private get _staticNodes(): ITreeNodeStatic<TRow>[] {
		if (!this._staticNodesCache) {
			this._staticNodesCache = this.buildStaticNodes()
		}
		return this._staticNodesCache
	}

	private get _nodeMap(): Map<string | number, ITreeNodeStatic<TRow>> {
		if (!this._nodeMapCache) {
			this._nodeMapCache = new Map(this._staticNodes.map(n => [n.id, n]))
		}
		return this._nodeMapCache
	}

	private get _sortedNodeIds(): (string | number)[] {
		if (!this._sortedNodeIdsCache) {
			this._sortedNodeIdsCache = this.computeSortedIds()
		}
		return this._sortedNodeIdsCache
	}

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		if (options?.parentKey) this.parentKey = options.parentKey
		if (options?.idKey) this.idKey = options.idKey
		if (options?.expandedByDefault) this.expandedByDefault = options.expandedByDefault
		if (options?.paginateBy) this.paginateBy = options.paginateBy

		// Initialize expansion state if data already present
		if (this.expandedByDefault && this.allData.length > 0) {
			const parentIds = this._staticNodes.filter(n => n.hasChildren).map(n => n.id)
			this.expandedNodes = new Set(parentIds)
		}

		this.updatePageData()
	}

	protected _applyTreeData(rows: TRow[], preserveDecryptedCache: boolean = false): void {
		if (!preserveDecryptedCache) {
			this._decryptedNodeMap.clear()
		}
		this.invalidateStaticCache()
		this._assignAllData(rows, preserveDecryptedCache)
		if (this.expandedByDefault) {
			const parentIds = this._staticNodes.filter(n => n.hasChildren).map(n => n.id)
			const existingIds = new Set(this._staticNodes.map(n => n.id))
			const validExisting = Array.from(this.expandedNodes).filter(id => existingIds.has(id))
			this.expandedNodes = new Set([...validExisting, ...parentIds])
		} else {
			// Retain already-expanded nodes that still exist in the updated data
			const existingIds = new Set(this._staticNodes.map(n => n.id))
			this.expandedNodes = new Set(Array.from(this.expandedNodes).filter(id => existingIds.has(id)))
		}
	}

	override setData(data: TRow[]): Promise<void> | void {
		if (typeof this.batchSize === 'number' && this.batchSize > 0 && Array.isArray(data) && data.length > this.batchSize) {
			return this._setDataBatchedTree(data)
		}
		if (!this.isEncryptionEnabled) {
			this._applyTreeData(Array.isArray(data) ? data : [])
			this.loadPageData()
			return
		}
		return this._setDataEncrypted(data)
	}

	protected async _setDataBatchedTree(data: TRow[]): Promise<void> {
		const batchGen = ++this._batchGeneration
		const batchSize = this.batchSize as number
		const total = data.length
		this.rowCount = total
		this.loadedBatches.clear()
		this.loadedBatches.add(1)
		this.clearDecryptedCache()

		// Batch 1: Immediate ingestion and render
		const batch1 = data.slice(0, batchSize)
		let processedBatch1 = batch1
		if (this.isEncryptionEnabled) {
			const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, batch1)
			if (isPreEnc) {
				if (this.searchIndex) {
					await this.indexPreEncryptedRows(batch1)
				}
				this._applyTreeData(batch1)
				if (this.encryption?.decryptedCache) {
					await this.populateDecryptedCache(batch1)
					for (const r of batch1) {
						const dec = this.getDecryptedRow(r)
						const id = (r as any)[this.idKey] ?? (r as any).id
						if (dec && id !== undefined && id !== null) {
							this._decryptedNodeMap.set(id, dec)
						}
					}
				}
			} else {
				processedBatch1 = await this.encryptRows(batch1)
				this._applyTreeData(processedBatch1)
				if (this.encryption?.decryptedCache) {
					for (let i = 0; i < processedBatch1.length; i++) {
						this.cacheDecryptedRow(processedBatch1[i], batch1[i])
						const id = (batch1[i] as any)[this.idKey] ?? (batch1[i] as any).id
						if (id !== undefined && id !== null) {
							this._decryptedNodeMap.set(id, batch1[i])
						}
					}
				}
			}
		} else {
			this._applyTreeData(processedBatch1)
		}

		if (this.onBatchLoaded) {
			try {
				this.onBatchLoaded({
					pageNumber: 1,
					rows: batch1,
					totalLoaded: this.allData.length,
					rowCount: total
				})
			} catch (e) {
				console.error('[Katlux Providers] onBatchLoaded error:', e)
			}
		}

		if (this.batchLoad !== 'onDemand' && total > batchSize) {
			this.isBatchLoading = true
			this.batchProgress = {
				loaded: this.allData.length,
				total,
				percent: Math.min(99, Math.round((this.allData.length / total) * 100))
			}
		}

		await this.loadPageData()

		if (this.batchLoad === 'onDemand' || this.allData.length >= total) {
			this.isBatchLoading = false
			this.batchProgress = { loaded: this.allData.length, total, percent: Math.round((this.allData.length / total) * 100) }
			this.notify()
			return
		}

		this.isBatchLoading = true
		this.batchProgress = {
			loaded: this.allData.length,
			total,
			percent: Math.min(99, Math.round((this.allData.length / total) * 100))
		}
		this.notify()

		let pageNum = 2
		for (let i = batchSize; i < total; i += batchSize) {
			await new Promise(resolve => setTimeout(resolve, 0))
			if (batchGen !== this._batchGeneration) return

			const nextChunk = data.slice(i, i + batchSize)
			let processedChunk = nextChunk
			if (this.isEncryptionEnabled) {
				const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, nextChunk)
				if (isPreEnc) {
					if (this.searchIndex) {
						await this.indexPreEncryptedRows(nextChunk)
					}
					if (this.encryption?.decryptedCache) {
						await this.populateDecryptedCache(nextChunk)
					}
				} else {
					processedChunk = await this.encryptRows(nextChunk)
					if (this.encryption?.decryptedCache) {
						for (let j = 0; j < processedChunk.length; j++) {
							this.cacheDecryptedRow(processedChunk[j], nextChunk[j])
						}
					}
				}
			}

			this._applyTreeData([...this.allData, ...processedChunk], true)
			if (this.isEncryptionEnabled && this.encryption?.decryptedCache) {
				for (const [id, dec] of this._decryptedCache.entries()) {
					this._decryptedNodeMap.set(id, dec)
				}
			}
			await this.loadPageData()

			if (this.onBatchLoaded) {
				try {
					this.onBatchLoaded({
						pageNumber: pageNum,
						rows: nextChunk,
						totalLoaded: this.allData.length,
						rowCount: total
					})
				} catch (e) {
					console.error('[Katlux Providers] onBatchLoaded error:', e)
				}
			}

			this.loadedBatches.add(pageNum)
			this.batchProgress = {
				loaded: this.allData.length,
				total,
				percent: Math.min(100, Math.round((this.allData.length / total) * 100))
			}
			this.notify()
			pageNum++
		}

		if (batchGen === this._batchGeneration) {
			this.isBatchLoading = false
			this.batchProgress = { loaded: this.allData.length, total, percent: 100 }
			this.notify()
		}
	}

	protected override async _setDataEncrypted(data: TRow[]): Promise<void> {
		this.loading = true
		this.clearDecryptedCache()
		try {
			const rows = Array.isArray(data) ? data : []
			const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, rows)
			if (isPreEnc) {
				if (this.searchIndex) {
					await this.indexPreEncryptedRows(rows)
				}
				this._applyTreeData(rows)
				if (this.encryption?.decryptedCache) {
					await this.populateDecryptedCache(rows)
					for (const r of rows) {
						const dec = this.getDecryptedRow(r)
						const id = (r as any)[this.idKey] ?? (r as any).id
						if (dec && id !== undefined && id !== null) {
							this._decryptedNodeMap.set(id, dec)
						}
					}
				}
				await this.loadPageData()
				return
			}
			const encryptedRows = await this.encryptRows(rows)
			this._applyTreeData(encryptedRows)
			if (this.encryption?.decryptedCache) {
				for (let i = 0; i < encryptedRows.length; i++) {
					this.cacheDecryptedRow(encryptedRows[i], rows[i])
					const id = (rows[i] as any)[this.idKey] ?? (rows[i] as any).id
					if (id !== undefined && id !== null) {
						this._decryptedNodeMap.set(id, rows[i])
					}
				}
			}
			await this.loadPageData()
		} catch (err) {
			this.error = err
			console.warn('[Katlux Providers] CTreeClientDataProvider encryption error', err)
		} finally {
			this.loading = false
		}
	}

	override async setDataChunked(data: TRow[], options?: ISetDataChunkedOptions): Promise<void> {
		if (!this.isEncryptionEnabled) {
			const ret = this.setData(data)
			if (ret instanceof Promise) await ret
			options?.onProgress?.({ processed: data.length, total: data.length, percent: 100 })
			return
		}
		this.loading = true
		this.clearDecryptedCache()
		try {
			const rows = Array.isArray(data) ? data : []
			const isPreEnc = this.encryption?.preEncrypted ?? isDataEncrypted(undefined, rows)
			if (isPreEnc) {
				if (this.searchIndex) {
					await this.indexPreEncryptedRows(rows)
				}
				this._applyTreeData(rows)
				if (this.encryption?.decryptedCache) {
					await this.populateDecryptedCache(rows)
					for (const r of rows) {
						const dec = this.getDecryptedRow(r)
						const id = (r as any)[this.idKey] ?? (r as any).id
						if (dec && id !== undefined && id !== null) {
							this._decryptedNodeMap.set(id, dec)
						}
					}
				}
				options?.onProgress?.({ processed: rows.length, total: rows.length, percent: 100 })
				await this.loadPageData()
				return
			}
			const encryptedRows = await this.encryptRowsChunked(rows, options)
			this._applyTreeData(encryptedRows)
			if (this.encryption?.decryptedCache) {
				for (let i = 0; i < encryptedRows.length; i++) {
					this.cacheDecryptedRow(encryptedRows[i], rows[i])
					const id = (rows[i] as any)[this.idKey] ?? (rows[i] as any).id
					if (id !== undefined && id !== null) {
						this._decryptedNodeMap.set(id, rows[i])
					}
				}
			}
			await this.loadPageData()
		} catch (err) {
			this.error = err
			console.warn('[Katlux Providers] CTreeClientDataProvider setDataChunked error', err)
		} finally {
			this.loading = false
		}
	}

	private buildStaticNodes(): ITreeNodeStatic<TRow>[] {
		const allData = this.allData || []
		const nodeMap = new Map<string | number, ITreeNodeStatic<TRow>>()
		const childrenMap = new Map<string | number, (string | number)[]>()

		// First pass: create nodes
		allData.forEach((item: TRow) => {
			const id = item[this.idKey]
			const parentId = item[this.parentKey] != null ? item[this.parentKey] : null

			nodeMap.set(id, {
				data: item,
				id,
				parentId,
				depth: 0,
				hasChildren: false,
				childIds: []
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
			node.childIds = validChildIds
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

	protected override onSortUpdated(): void {
		this._sortedNodeIdsCache = null
		this._allVisibleRowsCache = null
		super.onSortUpdated()
	}

	override setSortList(sortList: IDataSort[], immediate: boolean = false): void | Promise<void> {
		this._sortedNodeIdsCache = null
		this._allVisibleRowsCache = null
		return super.setSortList(sortList, immediate)
	}

	private computeSortedIds(): (string | number)[] {
		const nodes = this._staticNodes
		if (nodes.length === 0) return []

		const sortedIds: (string | number)[] = []
		const nodeMap = this._nodeMap

		const sortNodes = (nodesToSort: ITreeNodeStatic<TRow>[]): ITreeNodeStatic<TRow>[] => {
			if (!this.sortList || this.sortList.length === 0) return nodesToSort
			const nodeById = new Map<string | number, ITreeNodeStatic<TRow>>()
			const nodeByData = new Map<any, ITreeNodeStatic<TRow>>()
			for (const n of nodesToSort) {
				nodeById.set(n.id, n)
				if (n.data) nodeByData.set(n.data, n)
			}
			const dataRows = nodesToSort.map(n => n.data as TDataRow)
			const encryption = this.encryption
			const rangeBuckets = (encryption as any)?.rangeBuckets || (encryption as any)?.shadowBuckets
			const locale = this.locale ?? this._options?.locale ?? encryption?.locale
			const sortedData = sortData(this.sortList, dataRows, {
				rangeBuckets,
				locale,
				resolveValue: (row: any, field: string) => {
					if (this.encryption?.decryptedCache) {
						const decrypted = this.getDecryptedRow(row)
							?? (this._decryptedNodeMap.get((row as any)?.[this.idKey] ?? (row as any)?.id) as any)
						if (decrypted && decrypted[field] !== undefined) {
							return decrypted[field]
						}
					}
					const val = row[field]
					if (isEncryptedPayload(val) && rangeBuckets?.[field]) {
						if (row[`${field}_bucket`] !== undefined) return row[`${field}_bucket`]
						const entry = this.searchIndex?.getEntry(row, field)
						if (entry?.bucket !== undefined) return entry.bucket
					}
					return val
				}
			})
			const sortedNodes: ITreeNodeStatic<TRow>[] = []
			const visited = new Set<ITreeNodeStatic<TRow>>()
			for (const row of sortedData) {
				const id = row?.[this.idKey] ?? row?.id
				const found = (id !== undefined && id !== null ? nodeById.get(id) : undefined) ?? nodeByData.get(row)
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
			const sortedChildren = sortNodes(childNodes)
			for (const child of sortedChildren) {
				traverse(child)
			}
		}

		const roots = nodes.filter(n => n.parentId === null)
		const sortedRoots = sortNodes(roots)
		sortedRoots.forEach(root => traverse(root))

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

	private isNodeVisible(
		node: ITreeNodeStatic,
		nodeMap: Map<string | number, ITreeNodeStatic>,
		visibilityCache?: Map<string | number, boolean>
	): boolean {
		if (visibilityCache?.has(node.id)) {
			return visibilityCache.get(node.id)!
		}

		if (node.parentId === null || !nodeMap.has(node.parentId)) {
			visibilityCache?.set(node.id, true)
			return true
		}

		// Fast path: if parent is already cached, child is visible if parent is visible AND parent is expanded
		if (visibilityCache?.has(node.parentId)) {
			const parentVisible = visibilityCache.get(node.parentId)!
			const isVisible = parentVisible && this.expandedNodes.has(node.parentId)
			visibilityCache.set(node.id, isVisible)
			return isVisible
		}

		const visited = new Set<string | number>([node.id])
		let currentId: string | number | null = node.parentId
		let isVisible = true

		while (currentId !== null) {
			if (visited.has(currentId)) {
				// Cycle detected: prevent infinite loop and allow cycle head to be visible
				break
			}
			visited.add(currentId)

			if (visibilityCache?.has(currentId)) {
				const ancestorVisible = visibilityCache.get(currentId)!
				if (!ancestorVisible) {
					isVisible = false
					break
				}
			}

			const parent = nodeMap.get(currentId)
			if (!parent) break

			const parentExpanded = this.expandedNodes.has(currentId)
			if (!parentExpanded) {
				isVisible = false
				break
			}

			currentId = (parent.parentId !== null && nodeMap.has(parent.parentId)) ? parent.parentId : null
		}

		visibilityCache?.set(node.id, isVisible)
		return isVisible
	}

	private paginateNodes(visible: ITreeNode<TRow>[]): ITreeNode<TRow>[] {
		const pageSize = this.pageSize
		const currentPage = this.currentPage

		if (pageSize <= 0) {
			this.rowCount = visible.length
			return visible
		}

		if (this.paginateBy === 'root') {
			const nodeMap = this._nodeMap
			const rootNodes = visible.filter(n => n.parentId === null || !nodeMap.has(n.parentId))
			const startIndex = (currentPage - 1) * pageSize
			const endIndex = startIndex + pageSize
			const paginatedRoots = rootNodes.slice(startIndex, endIndex)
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

			const result = visible.filter(node => paginatedRootIds.has(getRootId(node)))
			this.rowCount = rootNodes.length
			return result
		} else {
			const startIndex = (currentPage - 1) * pageSize
			const endIndex = startIndex + pageSize
			this.rowCount = visible.length
			return visible.slice(startIndex, endIndex)
		}
	}

	private _buildFilteredHierarchy(matchingIds: Set<string | number>): ITreeNode<TRow>[] {
		const nodeMap = this._nodeMap
		const sortedIds = this._sortedNodeIds
		const visibleIds = new Set<string | number>()
		const filterExpanded = new Set<string | number>(this.expandedNodes)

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

	private updatePageData(): void {
		if (!this._staticNodesCache || this._staticNodesCache.length !== this.allData.length) {
			this.invalidateStaticCache()
		}

		const nodeMap = this._nodeMap
		const sortedIds = this._sortedNodeIds

		// Apply filtering if present
		if (this.filter && this.filter.active !== false) {
			if (!this._filteredNodesCache) {
				let warnedUncached = false
				const filterEvaluator = (node: any) => {
					if (this._activeFilterEvaluator) {
						return this._activeFilterEvaluator(node)
					}
					const rowData = node.data || (node as any)
					if (this.encryption?.decryptedCache) {
						const dec = this.getDecryptedRow(rowData) || this._decryptedNodeMap.get(node.id)
						if (dec !== undefined) {
							return evaluateFilter(this.filter!, dec, this._getNormalizeOptions())
						}
						if (this._hasEncryptedRowFilterField(rowData, this.filter!)) {
							if (!warnedUncached) {
								warnedUncached = true
								console.warn(
									'[Katlux Providers] Encrypted tree node skipped during filter evaluation because its decrypted cache entry is unavailable.'
								)
							}
							return false
						}
					}
					return evaluateFilter(this.filter!, rowData, this._getNormalizeOptions())
				}
				const matchingNodes = this._staticNodes.filter(filterEvaluator)
				const matchingIds = new Set(matchingNodes.map(node => node.id))
				this._filteredNodesCache = this._buildFilteredHierarchy(matchingIds)
			}

			const filteredNodes = this._filteredNodesCache
			this.filteredData = filteredNodes as unknown as TRow[]
			const paginated = this.paginateNodes(filteredNodes)
			if (this.pageSize <= 0) {
				this.pageData = paginated.map(node => {
					const decrypted = this.isEncryptionEnabled
						? (this.getDecryptedRow(node.data) || this._decryptedNodeMap.get(node.id))
						: undefined
					const nodeData = decrypted ? { ...node.data, ...decrypted } : node.data
					return {
						...nodeData,
						...node,
						data: nodeData,
						__treeNode: node
					}
				}) as unknown as TRow[]
			} else if (!this.isEncryptionEnabled) {
				this.pageData = paginated.map(node => {
					return {
						...node.data,
						...node,
						data: node.data,
						__treeNode: node
					}
				}) as unknown as TRow[]
			}
			if (this.allData.length > 0) {
				this.initialLoad = false
			}
			return
		}

		// Standard rendering: calculate visible nodes based on expansion
		const visible = this.visibleRows
		this.pageData = visible.map(node => {
			const decrypted = this.isEncryptionEnabled
				? (this.getDecryptedRow(node.data) || this._decryptedNodeMap.get(node.id))
				: undefined
			const nodeData = decrypted ? { ...node.data, ...decrypted } : node.data
			return {
				...nodeData,
				...node,
				__treeNode: node
			}
		}) as unknown as TRow[]

		if (this.allData.length > 0) {
			this.initialLoad = false
		}
	}

	protected override _executeLoadPageDataSync(): void {
		if (this._filterDirty) {
			this._activeFilterEvaluator = null
		} else if (!this.filter || this.filter.active === false) {
			this._activeFilterEvaluator = null
		}
		this._filterDirty = false

		this.batchUpdates(() => {
			this.loading = true
			this.error = null
			try {
				this.updatePageData()
			} catch (err) {
				this.error = err
				console.warn('[Katlux Providers] CTreeClientDataProvider loadPageData error', err)
			} finally {
				this.loading = false
				this.initialLoad = false
			}
		})
	}

	protected override async _executeLoadPageData(): Promise<void> {
		if (this._filterDirty) {
			if (this.encryption?.decryptedCache && this.filter && this.filter.active !== false) {
				if (this._hasUnindexedEncryptedFilter(this.filter, this.allData)) {
					const uncached = this.allData.filter(r => r !== undefined && r !== null && !this.getDecryptedRow(r))
					if (uncached.length > 0) {
						await this.populateDecryptedCache(uncached)
					}
				}
			}
			this.warnIfEncryptedFilterWithoutSupport(this.filter, this.allData)
			if (this.searchIndex && this.filter && this.filter.active !== false) {
				this._activeFilterEvaluator = await this.searchIndex.createFilterEvaluator(this.filter)
			} else if (this.encryption?.decryptedCache && this.filter && this.filter.active !== false) {
				let warnedUncached = false
				this._activeFilterEvaluator = (node: any) => {
					const rowData = node.data || (node as any)
					const dec = this.getDecryptedRow(rowData) || this._decryptedNodeMap.get(node.id)
					if (dec !== undefined) {
						return evaluateFilter(this.filter!, dec, this._getNormalizeOptions())
					}
					if (this._hasEncryptedRowFilterField(rowData, this.filter!)) {
						if (!warnedUncached) {
							warnedUncached = true
							console.warn(
								'[Katlux Providers] Encrypted tree node skipped during filter evaluation because its decrypted cache entry is unavailable.'
							)
						}
						return false
					}
					return evaluateFilter(this.filter!, rowData, this._getNormalizeOptions())
				}
			} else {
				this._activeFilterEvaluator = null
			}
		} else if (!this.filter || this.filter.active === false) {
			this._activeFilterEvaluator = null
		}
		this._filterDirty = false

		if (!this.isEncryptionEnabled) {
			this.batchUpdates(() => {
				this.loading = true
				this.error = null
				try {
					this.updatePageData()
				} catch (err) {
					this.error = err
					console.warn('[Katlux Providers] CTreeClientDataProvider loadPageData error', err)
				} finally {
					this.loading = false
					this.initialLoad = false
				}
			})
			return
		}

		// Encrypted path: keep loading = true and batch updates until decryption completes
		await this.batchUpdates(async () => {
			this.loading = true
			this.error = null
			try {
				if (this.encryption?.decryptedCache && this.sortList.length > 0) {
					const hasEncryptedSort = this.sortList.some(s => this.isFieldEncrypted(s.field, this.allData))
					if (hasEncryptedSort) {
						const nodesToDecrypt = this._staticNodes.filter(
							node => !this._decryptedNodeMap.has(node.id) && !this.getDecryptedRow(node.data)
						)
						if (nodesToDecrypt.length > 0) {
							const rawRowsToDecrypt = nodesToDecrypt.map(node => ({
								...node.data,
								...node,
								__treeNode: node
							}))
							const { rows, decrypted } = await this.decryptRows(rawRowsToDecrypt as any)
							if (decrypted) {
								for (const r of rows) {
									const id = (r as any)[this.idKey] ?? (r as any).id
									if (id !== undefined && id !== null) {
										this._decryptedNodeMap.set(id, r)
										if (this.encryption?.decryptedCache) {
											this.cacheDecryptedRow(id, r)
											const matchingNode = nodesToDecrypt.find(n => n.id === id)
											if (matchingNode?.data) {
												this.cacheDecryptedRow(matchingNode.data, r)
											}
										}
									}
								}
								this._sortedNodeIdsCache = null
							}
						}
					}
				}

				const needsVerification = Boolean(
					this.searchIndex &&
					this.filter &&
					this.filter.active !== false &&
					this.searchIndex.requiresPostVerification(this.filter)
				)

				if (needsVerification && !this._filteredNodesCache) {
					if (!this._staticNodesCache || this._staticNodesCache.length !== this.allData.length) {
						this.invalidateStaticCache()
					}

					const candidateNodes = this._staticNodes.filter(node =>
						this._activeFilterEvaluator ? this._activeFilterEvaluator(node) : true
					)

					const candidatesToDecrypt = candidateNodes.filter(node => !this._decryptedNodeMap.has(node.id) && !this.getDecryptedRow(node.data))
					if (candidatesToDecrypt.length > 0) {
						const rawRowsToDecrypt = candidatesToDecrypt.map(node => ({
							...node.data,
							...node,
							__treeNode: node
						}))
						const { rows, decrypted } = await this.decryptRows(rawRowsToDecrypt as any)
						if (decrypted) {
							for (const r of rows) {
								const id = (r as any)[this.idKey] ?? (r as any).id
								if (id !== undefined && id !== null) {
									this._decryptedNodeMap.set(id, r)
									if (this.encryption?.decryptedCache) {
										this.cacheDecryptedRow(id, r)
										const matchingNode = candidatesToDecrypt.find(n => n.id === id)
										if (matchingNode?.data) {
											this.cacheDecryptedRow(matchingNode.data, r)
										}
									}
								}
							}
						}
					}

					const verifiedMatchingNodes = candidateNodes.filter(node => {
						const decrypted = this.getDecryptedRow(node.data) || this._decryptedNodeMap.get(node.id)
						const evalData = decrypted ? { ...node.data, ...decrypted } : node.data
						return this.searchIndex!.verifyDecryptedRow(evalData, this.filter)
					})

					const matchingIds = new Set(verifiedMatchingNodes.map(node => node.id))
					this._filteredNodesCache = this._buildFilteredHierarchy(matchingIds)
					this.filteredData = this._filteredNodesCache as unknown as TRow[]
					this.rowCount = this._filteredNodesCache.length
				}

				const targetNodes = this.pageSize <= 0
					? this.allVisibleNodes
					: this.allVisibleNodes.slice((this.currentPage - 1) * this.pageSize, (this.currentPage - 1) * this.pageSize + this.pageSize)

				const nodesToDecrypt = targetNodes.filter(node => !this._decryptedNodeMap.has(node.id) && !this.getDecryptedRow(node.data))
				if (nodesToDecrypt.length > 0) {
					const rawRowsToDecrypt = nodesToDecrypt.map(node => ({
						...node.data,
						...node,
						__treeNode: node
					}))
					const { rows, decrypted } = await this.decryptRows(rawRowsToDecrypt as any)
					if (decrypted) {
						for (const r of rows) {
							const id = (r as any)[this.idKey] ?? (r as any).id
							if (id !== undefined && id !== null) {
								this._decryptedNodeMap.set(id, r)
								if (this.encryption?.decryptedCache) {
									this.cacheDecryptedRow(id, r)
									const matchingNode = nodesToDecrypt.find(n => n.id === id)
									if (matchingNode?.data) {
										this.cacheDecryptedRow(matchingNode.data, r)
									}
								}
							}
						}
					}
				}

				const fullyDecryptedNodes = targetNodes.map(node => {
					const decrypted = this.getDecryptedRow(node.data) || this._decryptedNodeMap.get(node.id)
					const nodeData = decrypted ? { ...node.data, ...decrypted } : node.data
					return {
						...nodeData,
						...node,
						data: nodeData,
						__treeNode: node
					}
				})

				if (this.pageSize <= 0) {
					this._allVisibleRowsCache = fullyDecryptedNodes as any
					this.pageData = [...(this._allVisibleRowsCache ?? [])]
				} else {
					this._allVisibleRowsCache = null
					this.pageData = fullyDecryptedNodes as any
				}
				if (this.allData.length > 0) {
					this.initialLoad = false
				}
			} catch (err) {
				this.error = err
				console.warn('[Katlux Providers] CTreeClientDataProvider loadPageData error', err)
			} finally {
				this.loading = false
				this.initialLoad = false
			}
		})
	}

	override async refreshData(options?: { disableCache?: boolean }): Promise<void> {
		this.invalidateStaticCache()
		await super.refreshData(options)
	}

	override setEncryption(encryption?: IProviderEncryptionOptions): void {
		super.setEncryption(encryption)
		this._decryptedNodeMap.clear()
		this.invalidateStaticCache()
	}

	override clearEncryption(): void {
		super.clearEncryption()
		this._decryptedNodeMap.clear()
		this._filterDirty = true
		this._sortDirty = true
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
	}

	// Public Tree API
	get treeNodes(): ITreeNode<TRow>[] {
		return this._staticNodes.map(node => ({
			...node,
			isExpanded: this.expandedNodes.has(node.id)
		}))
	}

	get allVisibleNodes(): ITreeNode<TRow>[] {
		if (this.filter && this.filter.active) {
			if (!this._filteredNodesCache) {
				this.updatePageData()
			}
			return this._filteredNodesCache || []
		}

		const nodeMap = this._nodeMap
		const sortedIds = this._sortedNodeIds
		const visibleNodes: ITreeNode<TRow>[] = []
		const visibilityCache = new Map<string | number, boolean>()

		for (const id of sortedIds) {
			const staticNode = nodeMap.get(id)
			if (!staticNode) continue

			if (this.isNodeVisible(staticNode, nodeMap, visibilityCache)) {
				visibleNodes.push({
					...staticNode,
					isExpanded: this.expandedNodes.has(id)
				})
			}
		}

		return visibleNodes
	}

	override get rowMap(): readonly (TRow & ITreeNode<TRow> & { __treeNode: ITreeNode<TRow> })[] {
		return this.allVisibleRows
	}

	get allVisibleRows(): (TRow & ITreeNode<TRow> & { __treeNode: ITreeNode<TRow> })[] {
		if (!this._allVisibleRowsCache) {
			this._allVisibleRowsCache = this.allVisibleNodes.map(node => {
				const decrypted = this.isEncryptionEnabled
					? (this.getDecryptedRow(node.data) || this._decryptedNodeMap.get(node.id))
					: undefined
				const nodeData = decrypted ? { ...node.data, ...decrypted } : node.data
				return {
					...nodeData,
					...node,
					data: nodeData,
					__treeNode: node
				}
			})
			if (this.isEncryptionEnabled && this.pageData && this.pageData.length > 0) {
				const startIndex = this.pageSize <= 0 ? 0 : (this.currentPage - 1) * this.pageSize
				for (let i = 0; i < this.pageData.length; i++) {
					this._allVisibleRowsCache[startIndex + i] = this.pageData[i] as any
				}
			}
		}
		return this._allVisibleRowsCache
	}

	override async resolveRangeRows(startIndex: number, endIndex: number): Promise<TRow[]> {
		if (endIndex <= startIndex || startIndex < 0) return []
		const allRows = this.allVisibleRows
		const slice = allRows.slice(startIndex, endIndex)
		if (!slice || slice.length === 0) return []

		if (!this.isEncryptionEnabled) {
			return slice
		}

		const uncachedNodes = slice.filter(row => {
			const node = row.__treeNode || row
			return !this._decryptedNodeMap.has(node.id) && !this.getDecryptedRow(node.data)
		})

		if (uncachedNodes.length > 0) {
			const rawRowsToDecrypt = uncachedNodes.map(row => {
				const node = row.__treeNode || row
				return {
					...node.data,
					...node,
					__treeNode: node
				}
			})
			const { rows, decrypted } = await this.decryptRows(rawRowsToDecrypt as any)
			if (decrypted) {
				for (const r of rows) {
					const id = (r as any)[this.idKey] ?? (r as any).id
					if (id !== undefined && id !== null) {
						this._decryptedNodeMap.set(id, r)
						if (this.encryption?.decryptedCache) {
							this.cacheDecryptedRow(id, r)
							const matchingNode = uncachedNodes.find(row => (row.__treeNode || row).id === id)
							const nodeDataRef = matchingNode?.__treeNode?.data ?? matchingNode?.data
							if (nodeDataRef) {
								this.cacheDecryptedRow(nodeDataRef, r)
							}
						}
					}
				}
				this._allVisibleRowsCache = null
				this.notify()
			}
		}

		return this.allVisibleRows.slice(startIndex, endIndex)
	}

	override getWindowRows(startIndex: number, endIndex: number): Promise<TRow[]> {
		return this.resolveRangeRows(startIndex, endIndex)
	}

	get visibleRows(): ITreeNode<TRow>[] {
		return this.paginateNodes(this.allVisibleNodes)
	}

	getAllNodes(): ITreeNode<TRow>[] {
		return this.treeNodes
	}

	getFlatNodes(): ITreeNode<TRow>[] {
		return this.treeNodes
	}

	toggleNode(nodeId: string | number): void {
		if (this.filter && this.filter.active) {
			this._filteredNodesCache = null
		}
		this._allVisibleRowsCache = null
		if (this.expandedNodes.has(nodeId)) {
			this.expandedNodes.delete(nodeId)
		} else {
			this.expandedNodes.add(nodeId)
		}
		this.updatePageData()
		if (!this.isEncryptionEnabled) {
			this.notify()
		} else {
			this.loadPageData()
		}
	}

	expand(nodeId: string | number): void {
		if (this.filter && this.filter.active) {
			this._filteredNodesCache = null
		}
		this._allVisibleRowsCache = null
		this.expandedNodes.add(nodeId)
		this.updatePageData()
		if (!this.isEncryptionEnabled) {
			this.notify()
		} else {
			this.loadPageData()
		}
	}

	collapse(nodeId: string | number): void {
		if (this.filter && this.filter.active) {
			this._filteredNodesCache = null
		}
		this._allVisibleRowsCache = null
		this.expandedNodes.delete(nodeId)
		this.updatePageData()
		if (!this.isEncryptionEnabled) {
			this.notify()
		} else {
			this.loadPageData()
		}
	}

	expandNode(nodeId: string | number): void {
		this.expand(nodeId)
	}

	collapseNode(nodeId: string | number): void {
		this.collapse(nodeId)
	}

	expandAll(): void {
		if (this.filter && this.filter.active) {
			this._filteredNodesCache = null
		}
		this._allVisibleRowsCache = null
		const allIds = this._staticNodes.filter(n => n.hasChildren).map(n => n.id)
		this.expandedNodes = new Set(allIds)
		this.updatePageData()
		if (!this.isEncryptionEnabled) {
			this.notify()
		} else {
			this.loadPageData()
		}
	}

	collapseAll(): void {
		if (this.filter && this.filter.active) {
			this._filteredNodesCache = null
		}
		this._allVisibleRowsCache = null
		this.expandedNodes = new Set()
		this.updatePageData()
		if (!this.isEncryptionEnabled) {
			this.notify()
		} else {
			this.loadPageData()
		}
	}

	setExpandedNodes(nodes: Set<string | number> | (string | number)[]): void {
		if (this.filter && this.filter.active) {
			this._filteredNodesCache = null
		}
		this._allVisibleRowsCache = null
		this.expandedNodes = nodes instanceof Set ? new Set(nodes) : new Set(nodes || [])
		this.updatePageData()
		if (!this.isEncryptionEnabled) {
			this.notify()
		} else {
			this.loadPageData()
		}
	}

	getNode(nodeId: string | number): ITreeNode<TRow> | undefined {
		const staticNode = this._nodeMap.get(nodeId)
		if (!staticNode) return undefined
		return {
			...staticNode,
			isExpanded: this.expandedNodes.has(nodeId)
		}
	}

	getChildren(nodeId: string | number): ITreeNode<TRow>[] {
		return this.treeNodes.filter(n => n.parentId === nodeId)
	}

	getParent(nodeId: string | number): ITreeNode<TRow> | undefined {
		const node = this.getNode(nodeId)
		if (!node || node.parentId == null) return undefined
		return this.getNode(node.parentId)
	}

	/**
	 * Load the next page of visible tree rows without mutating `_currentPage`.
	 */
	override async loadMore(): Promise<void> {
		if (this.batchLoad === 'onDemand' && this.hasMissingBatches()) {
			return super.loadMore()
		}
		return ADataProvider.prototype.loadMore.call(this)
	}
}
