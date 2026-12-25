import { CFlatClientDataProvider } from './CFlatClientDataProvider'
import { evaluateFilter } from '../utils/filterLogic'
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
import type { ISetDataChunkedOptions } from './encryptionHelpers'
import { prepareIncomingEncryptedRows, resolveEncryptedSortValue } from './dataProviderHelpers/encryptionBatchHelpers'
import { computeBatchProgress, emitBatchLoaded } from './dataProviderHelpers/paginationBatchHelpers'
import { CLruMap } from './dataProviderHelpers/CLruMap'
import {
	buildFilteredTreeHierarchy,
	buildStaticTreeNodes,
	computeRetainedExpandedNodes,
	computeSortedTreeIds,
	hydrateTreeNodeRows,
	isTreeNodeVisible,
	paginateTreeNodes
} from './dataProviderHelpers/treeStructureHelpers'

export class CTreeClientDataProvider<TRow = TDataRow> extends CFlatClientDataProvider<TRow> implements ITreeDataProvider<TRow> {
	parentKey: string = 'parentId'
	override idKey: string = 'id'
	expandedByDefault: boolean = false
	paginateBy: TreePaginationMode = 'all'
	expandedNodes: Set<string | number> = new Set()

	private _staticNodesCache: ITreeNodeStatic<TRow>[] | null = null
	private _nodeMapCache: Map<string | number, ITreeNodeStatic<TRow>> | null = null
	private _sortedNodeIdsCache: (string | number)[] | null = null
	private _matchingNodeIdsCache: Set<string | number> | null = null
	private _filteredNodesCache: ITreeNode<TRow>[] | null = null
	private _allVisibleRowsCache: (TRow & ITreeNode<TRow> & { __treeNode: ITreeNode<TRow> })[] | null = null
	protected _decryptedNodeMap: Map<string | number, TRow> = new CLruMap(5000)
	protected _knownIds: Set<string | number> = new Set()
	protected _orphanNodesByRawParentId: Map<string | number, ITreeNodeStatic<TRow>[]> = new Map()
	protected _collapsedNodes: Set<string | number> = new Set()
	private _treeFilterEvaluator: ((node: ITreeNodeStatic<TRow>) => boolean) | null = null

	override clearDecryptedCache(): void {
		super.clearDecryptedCache()
		this._decryptedNodeMap.clear()
		this._sortedNodeIdsCache = null
		this._matchingNodeIdsCache = null
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
	}

	override invalidateDecryptedRow(rowOrId: unknown): void {
		super.invalidateDecryptedRow(rowOrId)
		if (rowOrId === undefined || rowOrId === null) return
		if (typeof rowOrId === 'object') {
			const idKey = this.idKey || 'id'
			const rowRec = rowOrId as Record<string, unknown>
			this._deleteCacheIdVariants(this._decryptedNodeMap, rowRec[idKey] ?? rowRec.id ?? rowRec._id)
		} else if (typeof rowOrId === 'string' || typeof rowOrId === 'number') {
			this._deleteCacheIdVariants(this._decryptedNodeMap, rowOrId)
		}
		this._sortedNodeIdsCache = null
		this._matchingNodeIdsCache = null
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
	}

	protected override _assignAllData(data: TRow[], preserveDecryptedCache: boolean = false): void {
		super._assignAllData(data, preserveDecryptedCache)
		if (!preserveDecryptedCache) this._decryptedNodeMap.clear()
		this._knownIds.clear()
		const idKey = this.idKey || 'id'
		for (let i = 0; i < this.allData.length; i++) {
			const id = (this.allData[i] as Record<string, unknown> | null | undefined)?.[idKey]
			if (typeof id === 'string' || typeof id === 'number') this._knownIds.add(id)
		}
		this.invalidateStaticCache()
	}

	/** Appends unique rows in-place using _knownIds and updates the cached static tree incrementally. */
	protected _appendUniqueTreeRows(rows: TRow[]): boolean {
		if (!Array.isArray(rows) || rows.length === 0) return false
		const idKey = this.idKey || 'id'
		const newRows: TRow[] = []
		for (let i = 0; i < rows.length; i++) {
			const row = rows[i]
			const id = (row as Record<string, unknown> | null | undefined)?.[idKey]
			if (typeof id !== 'string' && typeof id !== 'number') {
				newRows.push(row)
			} else if (!this._knownIds.has(id)) {
				this._knownIds.add(id)
				newRows.push(row)
			}
		}
		if (newRows.length === 0) return false

		if (!this._staticNodesCache || !this._nodeMapCache) {
			if (this.allData.length === 0) {
				this._staticNodesCache = []
				this._nodeMapCache = new Map()
				this._orphanNodesByRawParentId.clear()
			} else {
				// Materialize existing static tree before pushing newRows so subsequent appends stay O(chunk)
				void this._staticNodes
			}
		}

		for (let i = 0; i < newRows.length; i++) {
			this.allData.push(newRows[i])
		}
		this._appendStaticTreeNodes(newRows)

		this._sortedNodeIdsCache = null
		this._matchingNodeIdsCache = null
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
		this._filterDirty = true
		this._sortDirty = true
		return true
	}

	private _appendStaticTreeNodes(newRows: TRow[]): void {
		if (newRows.length === 0) return
		const staticNodes = this._staticNodesCache!
		const nodeMap = this._nodeMapCache!
		const idKey = this.idKey || 'id'
		const parentKey = this.parentKey || 'parentId'
		const newNodes: ITreeNodeStatic<TRow>[] = []
		const newNodeIds = new Set<string | number>()

		for (let i = 0; i < newRows.length; i++) {
			const item = newRows[i]
			const itemRec = item as Record<string, unknown> | null | undefined
			const id = itemRec?.[idKey] as string | number
			const rawParentId = itemRec?.[parentKey] != null ? (itemRec[parentKey] as string | number) : null
			const node: ITreeNodeStatic<TRow> = {
				data: item,
				id,
				parentId: rawParentId,
				depth: 0,
				hasChildren: false,
				childIds: []
			}
			staticNodes.push(node)
			if (id !== undefined && id !== null) {
				nodeMap.set(id, node)
				newNodeIds.add(id)
			}
			newNodes.push(node)
		}

		const resolved = new Set<ITreeNodeStatic<TRow>>()
		const visiting = new Set<ITreeNodeStatic<TRow>>()

		for (let i = 0; i < newNodes.length; i++) {
			const start = newNodes[i]
			if (resolved.has(start)) continue
			const chain: ITreeNodeStatic<TRow>[] = []
			let curr: ITreeNodeStatic<TRow> | undefined = start
			while (curr && !resolved.has(curr)) {
				if (visiting.has(curr)) {
					const prev = chain.pop()
					if (prev) {
						prev.parentId = null
						prev.depth = 0
						resolved.add(prev)
						visiting.delete(prev)
					}
					break
				}
				visiting.add(curr)
				chain.push(curr)
				const rawParentId: string | number | null = curr.parentId
				if (rawParentId === null || rawParentId === curr.id || !nodeMap.has(rawParentId)) {
					curr.parentId = null
					curr.depth = 0
					if (rawParentId !== null && rawParentId !== curr.id) {
						let list = this._orphanNodesByRawParentId.get(rawParentId)
						if (!list) {
							list = []
							this._orphanNodesByRawParentId.set(rawParentId, list)
						}
						list.push(curr)
					}
					resolved.add(curr)
					visiting.delete(curr)
					chain.pop()
					break
				}
				const parent: ITreeNodeStatic<TRow> = nodeMap.get(rawParentId)!
				if (!newNodeIds.has(rawParentId) || resolved.has(parent)) {
					break
				}
				curr = parent
			}

			for (let k = chain.length - 1; k >= 0; k--) {
				const node = chain[k]
				visiting.delete(node)
				if (resolved.has(node)) continue
				const pId = node.parentId
				const parent = pId !== null ? nodeMap.get(pId) : undefined
				if (!parent) {
					node.parentId = null
					node.depth = 0
				} else {
					node.depth = parent.depth + 1
					if (node.id !== undefined && node.id !== null) {
						parent.childIds!.push(node.id)
					}
					parent.hasChildren = true
					if (this.expandedByDefault && !this._collapsedNodes.has(parent.id)) {
						this.expandedNodes.add(parent.id)
					}
				}
				resolved.add(node)
			}
		}

		for (let i = 0; i < newNodes.length; i++) {
			const parent = newNodes[i]
			if (parent.id === undefined || parent.id === null) continue
			const orphans = this._orphanNodesByRawParentId.get(parent.id)
			if (!orphans || orphans.length === 0) continue
			this._orphanNodesByRawParentId.delete(parent.id)

			const ancestorIds = new Set<string | number>()
			let cur: ITreeNodeStatic<TRow> | undefined = parent
			while (cur && !ancestorIds.has(cur.id)) {
				ancestorIds.add(cur.id)
				cur = cur.parentId !== null ? nodeMap.get(cur.parentId) : undefined
			}

			for (let j = 0; j < orphans.length; j++) {
				const orphan = orphans[j]
				if (ancestorIds.has(orphan.id)) continue
				orphan.parentId = parent.id
				if (orphan.id !== undefined && orphan.id !== null) {
					parent.childIds!.push(orphan.id)
				}
				parent.hasChildren = true
				if (this.expandedByDefault && !this._collapsedNodes.has(parent.id)) {
					this.expandedNodes.add(parent.id)
				}
				const stack: Array<{ node: ITreeNodeStatic<TRow>; depth: number }> = [
					{ node: orphan, depth: parent.depth + 1 }
				]
				while (stack.length > 0) {
					const entry = stack.pop()!
					entry.node.depth = entry.depth
					const childIds = entry.node.childIds
					if (childIds && childIds.length > 0) {
						for (let m = 0; m < childIds.length; m++) {
							const child = nodeMap.get(childIds[m])
							if (child) stack.push({ node: child, depth: entry.depth + 1 })
						}
					}
				}
			}
		}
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
		this._orphanNodesByRawParentId.clear()
		this._sortedNodeIdsCache = null
		this._matchingNodeIdsCache = null
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
	}

	clearVisibleCache(): void {
		this._allVisibleRowsCache = null
	}

	override setFilter(filter: IDataFilter | null, immediate: boolean = false): void | Promise<void> {
		this._matchingNodeIdsCache = null
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
		return super.setFilter(filter, immediate)
	}

	protected override onFilterUpdated(): void {
		this._matchingNodeIdsCache = null
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
		super.onFilterUpdated()
	}

	private get _staticNodes(): ITreeNodeStatic<TRow>[] {
		if (!this._staticNodesCache) {
			const nodes = buildStaticTreeNodes(this.allData || [], this.idKey, this.parentKey)
			this._staticNodesCache = nodes
			const nodeMap = new Map<string | number, ITreeNodeStatic<TRow>>()
			this._orphanNodesByRawParentId.clear()
			const parentKey = this.parentKey || 'parentId'
			for (let i = 0; i < nodes.length; i++) {
				const node = nodes[i]
				nodeMap.set(node.id, node)
				if (node.parentId === null) {
					const rawParentId = (node.data as Record<string, unknown> | null | undefined)?.[parentKey]
					if (typeof rawParentId === 'string' || typeof rawParentId === 'number') {
						let list = this._orphanNodesByRawParentId.get(rawParentId)
						if (!list) {
							list = []
							this._orphanNodesByRawParentId.set(rawParentId, list)
						}
						list.push(node)
					}
				}
			}
			this._nodeMapCache = nodeMap
		}
		return this._staticNodesCache
	}

	private get _nodeMap(): Map<string | number, ITreeNodeStatic<TRow>> {
		if (!this._nodeMapCache) {
			void this._staticNodes
		}
		return this._nodeMapCache!
	}

	private _computeSortedNodeIds(sortKeyMap?: Map<object, Record<string, unknown>>): (string | number)[] {
		const encryption = this.encryption
		const rangeBuckets = encryption?.rangeBuckets || encryption?.shadowBuckets
		const locale = this.locale ?? this._options?.locale ?? encryption?.locale
		return computeSortedTreeIds(
			this._staticNodes,
			this._nodeMap,
			this.sortList,
			this.idKey,
			{
				rangeBuckets,
				locale,
				resolveValue: (row: TDataRow, field: string) => {
					if (sortKeyMap && row && typeof row === 'object') {
						const precomputed = sortKeyMap.get(row as unknown as object)
						if (precomputed && field in precomputed) {
							return precomputed[field]
						}
					}
					return resolveEncryptedSortValue(
						row,
						field,
						rangeBuckets,
						encryption,
						(r) => this.getDecryptedRow(r),
						this.searchIndex,
						this._decryptedNodeMap,
						this.idKey
					)
				}
			}
		)
	}

	private get _sortedNodeIds(): (string | number)[] {
		if (!this._sortedNodeIdsCache) {
			this._sortedNodeIdsCache = this._computeSortedNodeIds()
		}
		return this._sortedNodeIdsCache
	}

	constructor(options?: ITreeDataProviderOptions) {
		super(options)
		if (options?.encryption?.maxDecryptedCacheSize !== undefined) {
			this._decryptedNodeMap = new CLruMap(this._resolveDecryptedCacheSize(options.encryption))
		}
		if (options?.parentKey) this.parentKey = options.parentKey
		if (options?.idKey) this.idKey = options.idKey
		if (options?.expandedByDefault) this.expandedByDefault = options.expandedByDefault
		if (options?.paginateBy) this.paginateBy = options.paginateBy
		if (this.expandedByDefault && this.allData.length > 0) {
			this.expandedNodes = new Set(this._staticNodes.filter(n => n.hasChildren).map(n => n.id))
		}
		this.updatePageData()
	}

	protected _applyTreeData(rows: TRow[], preserveDecryptedCache: boolean = false): void {
		if (!preserveDecryptedCache) this._decryptedNodeMap.clear()
		this.invalidateStaticCache()
		this._assignAllData(rows, preserveDecryptedCache)
		if (rows.length === 0) {
			this._collapsedNodes.clear()
		}
		this.expandedNodes = computeRetainedExpandedNodes(
			this._staticNodes,
			this.expandedNodes,
			this.expandedByDefault,
			this._collapsedNodes
		)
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

	private async _decryptAndCacheTreeNodes(nodesToDecrypt: ITreeNode<TRow>[] | ITreeNodeStatic<TRow>[]): Promise<boolean> {
		if (nodesToDecrypt.length === 0) return false
		const rawRowsToDecrypt = nodesToDecrypt.map(node => (node.data ?? node) as TRow)
		const { rows, decrypted } = await this.decryptRows(rawRowsToDecrypt)
		if (!decrypted) return false
		for (let i = 0; i < rows.length; i++) {
			const r = rows[i]
			const matchingNode = nodesToDecrypt[i]
			const rRec = r as Record<string, unknown> | null | undefined
			const id = matchingNode?.id ?? rRec?.[this.idKey] ?? rRec?.id
			if ((typeof id === 'string' || typeof id === 'number') && r !== undefined) {
				this._decryptedNodeMap.set(id, r)
				if (this.encryption?.decryptedCache) {
					this.cacheDecryptedRow(id, r)
					if (matchingNode?.data) this.cacheDecryptedRow(matchingNode.data, r)
				}
			}
		}
		return true
	}

	protected async _setDataBatchedTree(data: TRow[]): Promise<void> {
		const batchGen = ++this._batchGeneration
		const batchSize = this.batchSize as number
		const total = data.length
		this._expectedRowCount = total
		this.rowCount = total
		this.loadedBatches.clear()
		this.loadedBatches.add(1)
		this.clearDecryptedCache()

		const batch1 = data.slice(0, batchSize)
		if (this.isEncryptionEnabled) {
			const firstRes = await prepareIncomingEncryptedRows(this._getEncryptionHost(), batch1, { populateCache: true, decryptedNodeMap: this._decryptedNodeMap })
			this._applyTreeData(firstRes.rows, !firstRes.preEncrypted)
			if (firstRes.preEncrypted && this.encryption?.decryptedCache) {
				for (const [id, dec] of this._decryptedCache.entries()) this._decryptedNodeMap.set(id, dec)
			}
		} else {
			this._applyTreeData(batch1, false)
		}
		emitBatchLoaded(this.onBatchLoaded, { pageNumber: 1, rows: batch1, totalLoaded: this.allData.length, rowCount: total })

		if (this.batchLoad !== 'onDemand' && total > batchSize) {
			this.isBatchLoading = true
			this.batchProgress = computeBatchProgress(this.allData.length, total, true)
		}
		const pageLoadRes = this.loadPageData()
		if (pageLoadRes instanceof Promise) await pageLoadRes

		if (this.batchLoad === 'onDemand' || this.allData.length >= total) {
			this.isBatchLoading = false
			this.batchProgress = { loaded: this.allData.length, total, percent: Math.round((this.allData.length / total) * 100) }
			this.notify()
			return
		}

		this.isBatchLoading = true
		this.batchProgress = computeBatchProgress(this.allData.length, total, true)
		this.notify()

		let pageNum = 2
		let lastPageRefreshTime = Date.now()
		for (let i = batchSize; i < total; i += batchSize) {
			await new Promise(resolve => setTimeout(resolve, 0))
			if (batchGen !== this._batchGeneration) return
			const nextChunk = data.slice(i, i + batchSize)
			const processedRes = await prepareIncomingEncryptedRows(this._getEncryptionHost(), nextChunk, {
				populateCache: true,
				decryptedNodeMap: this._decryptedNodeMap
			})
			this._appendUniqueTreeRows(processedRes.rows)
			const needsPageFill = this.pageSize > 0 && (this.pageData?.length ?? 0) < this.pageSize
			const shouldThrottleRefresh = this.pageSize <= 0 && (Date.now() - lastPageRefreshTime >= 16)
			if (needsPageFill || shouldThrottleRefresh) {
				await this.loadPageData()
				lastPageRefreshTime = Date.now()
			}
			emitBatchLoaded(this.onBatchLoaded, { pageNumber: pageNum, rows: nextChunk, totalLoaded: this.allData.length, rowCount: total })
			this.loadedBatches.add(pageNum)
			this.batchProgress = computeBatchProgress(this.allData.length, total)
			this.notify()
			pageNum++
		}

		if (batchGen === this._batchGeneration) {
			if (this._filterDirty || this._sortDirty) {
				await this.loadPageData()
				if (batchGen !== this._batchGeneration) return
			}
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
			const res = await prepareIncomingEncryptedRows(this._getEncryptionHost(), rows, { populateCache: true, decryptedNodeMap: this._decryptedNodeMap })
			this._applyTreeData(res.rows, !res.preEncrypted && this.isEncryptionEnabled)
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
			const res = await prepareIncomingEncryptedRows(this._getEncryptionHost(), rows, {
				populateCache: true,
				chunkedOptions: options,
				decryptedNodeMap: this._decryptedNodeMap
			})
			this._applyTreeData(res.rows, !res.preEncrypted && this.isEncryptionEnabled)
			if (res.preEncrypted) {
				options?.onProgress?.({ processed: rows.length, total: rows.length, percent: 100 })
			}
			await this.loadPageData()
		} catch (err) {
			this.error = err
			console.warn('[Katlux Providers] CTreeClientDataProvider setDataChunked error', err)
		} finally {
			this.loading = false
		}
	}

	protected override onSortUpdated(): void {
		this._sortedNodeIdsCache = null
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
		super.onSortUpdated()
	}

	override setSortList(sortList: IDataSort[], immediate: boolean = false): void | Promise<void> {
		this._sortedNodeIdsCache = null
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
		return super.setSortList(sortList, immediate)
	}

	private paginateNodes(visible: ITreeNode<TRow>[]): ITreeNode<TRow>[] {
		const res = paginateTreeNodes(visible, this.pageSize, this.currentPage, this.paginateBy, this._nodeMap)
		this.rowCount = res.rowCount
		return res.rows
	}

	private _createTreeNodeFilterEvaluator(): (node: ITreeNodeStatic<TRow>) => boolean {
		let warnedUncached = false
		return (node: ITreeNodeStatic<TRow>) => {
			const rowData = (node.data ?? node) as TRow
			if (this.encryption?.decryptedCache) {
				const dec = this.getDecryptedRow(rowData) || this._decryptedNodeMap.get(node.id)
				if (dec !== undefined) return evaluateFilter(this.filter!, dec as TDataRow, this._getNormalizeOptions())
				if (this._hasEncryptedRowFilterField(rowData, this.filter!)) {
					if (!warnedUncached) {
						warnedUncached = true
						console.warn('[Katlux Providers] Encrypted tree node skipped during filter evaluation because its decrypted cache entry is unavailable.')
					}
					return false
				}
			}
			return evaluateFilter(this.filter!, rowData as TDataRow, this._getNormalizeOptions())
		}
	}

	/**
	 * Evaluates an active tree filter across all static nodes in bounded chunks, decrypting cache
	 * misses on the fly so datasets larger than `_decryptedCacheMaxSize` never drop matching nodes.
	 */
	private async _filterTreeNodesStreaming(nodes: ITreeNodeStatic<TRow>[]): Promise<Set<string | number>> {
		const evalFn = this._treeFilterEvaluator || this._createTreeNodeFilterEvaluator()
		const matchingIds = new Set<string | number>()
		if (nodes.length <= this._decryptedCacheMaxSize) {
			const uncachedNodes = nodes.filter(n => !this.getDecryptedRow(n.data) && !this._decryptedNodeMap.has(n.id))
			if (uncachedNodes.length > 0) {
				await this._decryptAndCacheTreeNodes(uncachedNodes)
			}
			for (let i = 0; i < nodes.length; i++) {
				if (evalFn(nodes[i])) {
					matchingIds.add(nodes[i].id)
				}
			}
			return matchingIds
		}
		await this._decryptRowsOnDemandInChunks(
			nodes,
			(node) => node.data,
			(chunk) => {
				for (let i = 0; i < chunk.length; i++) {
					const node = chunk[i]
					if (evalFn(node)) {
						matchingIds.add(node.id)
					}
				}
			},
			{
				populateCacheIfFits: false,
				totalItemCount: nodes.length,
				lookupExisting: (node, row) => this.getDecryptedRow(row) ?? this._decryptedNodeMap.get(node.id)
			}
		)
		return matchingIds
	}

	/**
	 * Post-verifies candidate tree nodes in bounded chunks so large candidate sets (> cache capacity)
	 * never lose decrypted rows to LRU eviction before verification.
	 */
	private async _verifyTreeCandidateNodesStreaming(candidateNodes: ITreeNodeStatic<TRow>[]): Promise<Set<string | number>> {
		const verifiedIds = new Set<string | number>()
		if (!candidateNodes || candidateNodes.length === 0) return verifiedIds
		const canCacheNodes = Boolean(this.encryption?.decryptedCache && candidateNodes.length <= this._decryptedCacheMaxSize)
		await this._decryptRowsOnDemandInChunks(
			candidateNodes,
			(node) => node.data,
			(chunk, decryptedByRow) => {
				for (let i = 0; i < chunk.length; i++) {
					const node = chunk[i]
					const dec = decryptedByRow.get(node.data as unknown as object)
						?? this.getDecryptedRow(node.data)
						?? this._decryptedNodeMap.get(node.id)
					if (this.searchIndex!.verifyDecryptedRow(dec ? { ...node.data, ...dec } : node.data, this.filter)) {
						verifiedIds.add(node.id)
					}
				}
			},
			{
				populateCacheIfFits: true,
				totalItemCount: candidateNodes.length,
				lookupExisting: (node, row) => this.getDecryptedRow(row) ?? this._decryptedNodeMap.get(node.id),
				onDecrypted: canCacheNodes
					? (node, dec) => { this._decryptedNodeMap.set(node.id, dec) }
					: undefined
			}
		)
		return verifiedIds
	}

	/**
	 * Resolves decrypted payloads for target visible tree nodes without losing entries to LRU
	 * eviction when `targetNodes.length` exceeds `_decryptedCacheMaxSize` (e.g. `pageSize <= 0`).
	 */
	private async _resolveDecryptedTreeNodeMap(
		targetNodes: ITreeNode<TRow>[]
	): Promise<{ nodeMap: Map<string | number, TRow>; didDecrypt: boolean }> {
		if (targetNodes.length === 0) {
			return { nodeMap: this._decryptedNodeMap, didDecrypt: false }
		}
		if (targetNodes.length <= this._decryptedCacheMaxSize) {
			const uncachedTarget = targetNodes.filter(n => !this._decryptedNodeMap.has(n.id) && !this.getDecryptedRow(n.data))
			const didDecrypt = uncachedTarget.length > 0 ? await this._decryptAndCacheTreeNodes(uncachedTarget) : false
			return { nodeMap: this._decryptedNodeMap, didDecrypt }
		}

		const localMap = new Map<string | number, TRow>()
		let didDecrypt = false
		await this._decryptRowsOnDemandInChunks(
			targetNodes,
			(node) => node.data,
			(chunk, decryptedByRow) => {
				for (let i = 0; i < chunk.length; i++) {
					const node = chunk[i]
					const dec = decryptedByRow.get(node.data as unknown as object)
						?? this.getDecryptedRow(node.data)
						?? this._decryptedNodeMap.get(node.id)
					if (dec !== undefined) {
						localMap.set(node.id, dec)
					}
				}
			},
			{
				populateCacheIfFits: false,
				lookupExisting: (node, row) => this.getDecryptedRow(row) ?? this._decryptedNodeMap.get(node.id),
				onDecrypted: (node, dec) => {
					didDecrypt = true
					this._decryptedNodeMap.set(node.id, dec)
					if (this.encryption?.decryptedCache) {
						this.cacheDecryptedRow(node.id, dec)
						if (node.data) this.cacheDecryptedRow(node.data, dec)
					}
				}
			}
		)
		return { nodeMap: localMap, didDecrypt }
	}

	private updatePageData(): void {
		if (!this._staticNodesCache || this._staticNodesCache.length !== this.allData.length) {
			this.invalidateStaticCache()
		}

		if (this.filter && this.filter.active !== false) {
			if (!this._filteredNodesCache) {
				let matchingIds = this._matchingNodeIdsCache
				if (!matchingIds) {
					const evalFn = this._treeFilterEvaluator || this._createTreeNodeFilterEvaluator()
					const matchingNodes = this._staticNodes.filter(evalFn)
					matchingIds = new Set(matchingNodes.map(node => node.id))
					this._matchingNodeIdsCache = matchingIds
				}
				this._filteredNodesCache = buildFilteredTreeHierarchy(matchingIds, this._nodeMap, this._sortedNodeIds, this.expandedNodes)
			}
			this.filteredData = this._filteredNodesCache as unknown as TRow[]
			const paginated = this.paginateNodes(this._filteredNodesCache)
			if (this.pageSize <= 0 || !this.isEncryptionEnabled) {
				this.pageData = hydrateTreeNodeRows(paginated, this.pageSize <= 0 && this.isEncryptionEnabled, (r) => this.getDecryptedRow(r), this._decryptedNodeMap) as unknown as TRow[]
			}
			if (this.allData.length > 0) this.initialLoad = false
			return
		}

		this.pageData = hydrateTreeNodeRows(this.visibleRows, this.isEncryptionEnabled, (r) => this.getDecryptedRow(r), this._decryptedNodeMap) as unknown as TRow[]
		if (this.allData.length > 0) this.initialLoad = false
	}

	protected override _executeLoadPageDataSync(): void {
		if (this._filterDirty || !this.filter || this.filter.active === false) {
			this._treeFilterEvaluator = null
			this._activeFilterEvaluator = null
			this._matchingNodeIdsCache = null
		}
		this._filterDirty = false
		this._sortDirty = false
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
		const filterActive = Boolean(this.filter && this.filter.active !== false)
		if (this._filterDirty) {
			this.warnIfEncryptedFilterWithoutSupport(this.filter, this.allData)
			if (this.searchIndex && filterActive) {
				this._treeFilterEvaluator = await this.searchIndex.createFilterEvaluator(this.filter)
				this._matchingNodeIdsCache = null
				this._filteredNodesCache = null
			} else if (this.encryption?.decryptedCache && filterActive) {
				this._treeFilterEvaluator = this._createTreeNodeFilterEvaluator()
				this._matchingNodeIdsCache = null
				this._filteredNodesCache = null
			} else {
				this._treeFilterEvaluator = null
				this._activeFilterEvaluator = null
				this._matchingNodeIdsCache = null
				this._filteredNodesCache = null
			}
		} else if (!filterActive) {
			this._treeFilterEvaluator = null
			this._activeFilterEvaluator = null
			this._matchingNodeIdsCache = null
			this._filteredNodesCache = null
		}
		this._filterDirty = false

		if (!this.isEncryptionEnabled) {
			this._executeLoadPageDataSync()
			return
		}

		await this.batchUpdates(async () => {
			this.loading = true
			this.error = null
			try {
				if (!this._staticNodesCache || this._staticNodesCache.length !== this.allData.length) {
					this.invalidateStaticCache()
				}

				if (!this._sortedNodeIdsCache) {
					let sortKeyMap: Map<object, Record<string, unknown>> | undefined
					if (this.encryption?.decryptedCache && this.sortList.length > 0) {
						const rangeBuckets = this.encryption?.rangeBuckets || this.encryption?.shadowBuckets
						const encryptedSortFields = this.sortList
							.filter(s => this.isFieldEncrypted(s.field, this.allData) && !rangeBuckets?.[s.field])
							.map(s => s.field)
						if (encryptedSortFields.length > 0) {
							sortKeyMap = await this._buildEncryptedSortKeyMap(
								this._staticNodes,
								(node) => node.data,
								encryptedSortFields,
								(node, row) => this.getDecryptedRow(row) ?? this._decryptedNodeMap.get(node.id)
							)
						}
					}
					this._sortedNodeIdsCache = this._computeSortedNodeIds(sortKeyMap)
				}
				this._sortDirty = false

				if (filterActive) {
					const needsVerification = Boolean(
						this.searchIndex && this.searchIndex.requiresPostVerification(this.filter)
					)
					if (!this._matchingNodeIdsCache) {
						const hasUnindexedEncrypted = Boolean(
							this.encryption?.decryptedCache && this._hasUnindexedEncryptedFilter(this.filter!, this.allData)
						)
						if (hasUnindexedEncrypted) {
							this._matchingNodeIdsCache = await this._filterTreeNodesStreaming(this._staticNodes)
							if (needsVerification) {
								const candidates = this._staticNodes.filter(n => this._matchingNodeIdsCache!.has(n.id))
								this._matchingNodeIdsCache = await this._verifyTreeCandidateNodesStreaming(candidates)
							}
						} else if (needsVerification) {
							const candidateNodes = this._staticNodes.filter(node =>
								this._treeFilterEvaluator ? this._treeFilterEvaluator(node) : true
							)
							this._matchingNodeIdsCache = await this._verifyTreeCandidateNodesStreaming(candidateNodes)
						} else {
							const evalFn = this._treeFilterEvaluator || this._createTreeNodeFilterEvaluator()
							this._matchingNodeIdsCache = new Set(this._staticNodes.filter(evalFn).map(n => n.id))
						}
						this._filteredNodesCache = null
					}

					if (!this._filteredNodesCache) {
						this._filteredNodesCache = buildFilteredTreeHierarchy(
							this._matchingNodeIdsCache,
							this._nodeMap,
							this._sortedNodeIds,
							this.expandedNodes
						)
					}
					this.filteredData = this._filteredNodesCache as unknown as TRow[]
				}

				const targetNodes = this.paginateNodes(filterActive ? (this._filteredNodesCache ?? []) : this.allVisibleNodes)
				const { nodeMap: decryptedMapForTarget } = await this._resolveDecryptedTreeNodeMap(targetNodes)

				const fullyDecryptedNodes = hydrateTreeNodeRows(targetNodes, true, (r) => this.getDecryptedRow(r), decryptedMapForTarget)
				if (this.pageSize <= 0) {
					this._allVisibleRowsCache = fullyDecryptedNodes
					this.pageData = [...(this._allVisibleRowsCache ?? [])] as unknown as TRow[]
				} else {
					this._allVisibleRowsCache = null
					this.pageData = fullyDecryptedNodes as unknown as TRow[]
				}
				if (this.allData.length > 0) this.initialLoad = false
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
		this._decryptedNodeMap = new CLruMap(this._resolveDecryptedCacheSize(encryption))
		this.invalidateStaticCache()
	}

	override clearEncryption(): void {
		super.clearEncryption()
		this._decryptedNodeMap.clear()
		this._filterDirty = true
		this._sortDirty = true
		this._matchingNodeIdsCache = null
		this._filteredNodesCache = null
		this._allVisibleRowsCache = null
	}

	get treeNodes(): ITreeNode<TRow>[] {
		return this._staticNodes.map(node => ({ ...node, isExpanded: this.expandedNodes.has(node.id) }))
	}

	get allVisibleNodes(): ITreeNode<TRow>[] {
		if (this.filter && this.filter.active !== false) {
			if (!this._filteredNodesCache) this.updatePageData()
			return this._filteredNodesCache || []
		}
		const nodeMap = this._nodeMap
		const visibleNodes: ITreeNode<TRow>[] = []
		const visibilityCache = new Map<string | number, boolean>()
		for (const id of this._sortedNodeIds) {
			const staticNode = nodeMap.get(id)
			if (staticNode && isTreeNodeVisible(staticNode, nodeMap, this.expandedNodes, visibilityCache)) {
				visibleNodes.push({ ...staticNode, isExpanded: this.expandedNodes.has(id) })
			}
		}
		return visibleNodes
	}

	override get rowMap(): readonly (TRow & ITreeNode<TRow> & { __treeNode: ITreeNode<TRow> })[] {
		return this.allVisibleRows
	}

	get allVisibleRows(): (TRow & ITreeNode<TRow> & { __treeNode: ITreeNode<TRow> })[] {
		if (!this._allVisibleRowsCache) {
			this._allVisibleRowsCache = hydrateTreeNodeRows(this.allVisibleNodes, this.isEncryptionEnabled, (r) => this.getDecryptedRow(r), this._decryptedNodeMap)
			if (this.isEncryptionEnabled && this.pageData && this.pageData.length > 0) {
				const startIndex = this.pageSize <= 0 ? 0 : (this.currentPage - 1) * this.pageSize
				for (let i = 0; i < this.pageData.length; i++) {
					this._allVisibleRowsCache[startIndex + i] = this.pageData[i] as (TRow & ITreeNode<TRow> & { __treeNode: ITreeNode<TRow> })
				}
			}
		}
		return this._allVisibleRowsCache
	}

	override async resolveRangeRows(startIndex: number, endIndex: number, options?: { signal?: AbortSignal }): Promise<TRow[]> {
		if (endIndex <= startIndex || startIndex < 0 || options?.signal?.aborted) return []
		if (!this.isEncryptionEnabled) {
			return this.allVisibleRows.slice(startIndex, endIndex)
		}
		const nodes = this.allVisibleNodes.slice(startIndex, endIndex)
		if (nodes.length === 0) return []

		const { nodeMap, didDecrypt } = await this._resolveDecryptedTreeNodeMap(nodes)
		if (didDecrypt) {
			this._allVisibleRowsCache = null
			this.notify()
		}
		return hydrateTreeNodeRows(nodes, true, (r) => this.getDecryptedRow(r), nodeMap) as unknown as TRow[]
	}

	override getWindowRows(startIndex: number, endIndex: number, options?: { signal?: AbortSignal }): Promise<TRow[]> {
		return this.resolveRangeRows(startIndex, endIndex, options)
	}

	get visibleRows(): ITreeNode<TRow>[] {
		return this.paginateNodes(this.allVisibleNodes)
	}

	getAllNodes(): ITreeNode<TRow>[] { return this.treeNodes }
	getFlatNodes(): ITreeNode<TRow>[] { return this.treeNodes }

	private _commitExpansionChange(): void {
		if (this.filter && this.filter.active !== false) this._filteredNodesCache = null
		this._allVisibleRowsCache = null
		this.updatePageData()
		if (!this.isEncryptionEnabled) this.notify()
		else this.loadPageData()
	}

	toggleNode(nodeId: string | number): void {
		if (this.expandedNodes.has(nodeId)) {
			this.expandedNodes.delete(nodeId)
			this._collapsedNodes.add(nodeId)
		} else {
			this.expandedNodes.add(nodeId)
			this._collapsedNodes.delete(nodeId)
		}
		this._commitExpansionChange()
	}

	expand(nodeId: string | number): void {
		this.expandedNodes.add(nodeId)
		this._collapsedNodes.delete(nodeId)
		this._commitExpansionChange()
	}

	collapse(nodeId: string | number): void {
		this.expandedNodes.delete(nodeId)
		this._collapsedNodes.add(nodeId)
		this._commitExpansionChange()
	}

	expandNode(nodeId: string | number): void { this.expand(nodeId) }
	collapseNode(nodeId: string | number): void { this.collapse(nodeId) }

	expandAll(): void {
		this._collapsedNodes.clear()
		this.expandedNodes = new Set(this._staticNodes.filter(n => n.hasChildren).map(n => n.id))
		this._commitExpansionChange()
	}

	collapseAll(): void {
		for (const id of this._knownIds) {
			this._collapsedNodes.add(id)
		}
		for (const id of this.expandedNodes) {
			this._collapsedNodes.add(id)
		}
		this.expandedNodes = new Set()
		this._commitExpansionChange()
	}

	setExpandedNodes(nodes: Set<string | number> | (string | number)[]): void {
		const nextExpanded = nodes instanceof Set ? new Set(nodes) : new Set(nodes || [])
		for (const id of this._knownIds) {
			if (nextExpanded.has(id)) this._collapsedNodes.delete(id)
			else this._collapsedNodes.add(id)
		}
		for (const id of this.expandedNodes) {
			if (!nextExpanded.has(id)) this._collapsedNodes.add(id)
		}
		this.expandedNodes = nextExpanded
		this._commitExpansionChange()
	}

	getNode(nodeId: string | number): ITreeNode<TRow> | undefined {
		const staticNode = this._nodeMap.get(nodeId)
		return staticNode ? { ...staticNode, isExpanded: this.expandedNodes.has(nodeId) } : undefined
	}

	getChildren(nodeId: string | number): ITreeNode<TRow>[] {
		return this.treeNodes.filter(n => n.parentId === nodeId)
	}

	getParent(nodeId: string | number): ITreeNode<TRow> | undefined {
		const node = this.getNode(nodeId)
		return node && node.parentId != null ? this.getNode(node.parentId) : undefined
	}
}
