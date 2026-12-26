import { type TDataRow, isEncrypted } from '@katlux/providers'
import type {
	IComputeNextTreeToggleParams,
	IComputeNextTreeToggleResult,
	ICreateTreeSelectionEvaluatorParams,
	IDataProviderLike,
	ITreeRowSelectionState,
	ITreeSelectionGraph,
	IVirtualTreeNodeMeta,
	IVirtualTreeRow
} from '@katlux/toolkit/types'
import { unwrapRefLike } from './cacheStateHelpers'

export type {
	IComputeNextTreeToggleParams,
	IComputeNextTreeToggleResult,
	ICreateTreeSelectionEvaluatorParams,
	ITreeRowSelectionState,
	ITreeSelectionGraph
} from '@katlux/toolkit/types'

export const DEFAULT_PARENT_KEY = 'parentId'

/**
 * Resolves a tree provider's parent identifier field, falling back to `DEFAULT_PARENT_KEY`.
 */
export function resolveTreeParentKey(dp?: IDataProviderLike | null): string {
	return dp?.parentKey || DEFAULT_PARENT_KEY
}

/**
 * Extracts only structural tree metadata fields from a row so encrypted datasets
 * never retain decrypted payload fields inside long-lived tree selection caches.
 * Only copies `row[parentKey]` when `parentKey` is explicitly provided.
 */
export function createTreeNodeSkeleton<T = TDataRow>(
	row: T,
	idKey: string,
	parentKey?: string
): T {
	if (!row || typeof row !== 'object') return row
	const r = row as IVirtualTreeRow
	const skeleton: IVirtualTreeRow = {}
	if (idKey in r && r[idKey] !== undefined) skeleton[idKey] = r[idKey]
	if (r.id !== undefined) skeleton.id = r.id
	if (r._id !== undefined) skeleton._id = r._id
	if (parentKey && parentKey in r && r[parentKey] !== undefined) skeleton[parentKey] = r[parentKey]
	if (r.childCount !== undefined) skeleton.childCount = r.childCount
	if (r.hasChildren !== undefined) skeleton.hasChildren = r.hasChildren
	if (r.depth !== undefined) skeleton.depth = r.depth
	if (r.__treeNode && typeof r.__treeNode === 'object') {
		const meta: IVirtualTreeNodeMeta = {}
		if (r.__treeNode.id !== undefined) meta.id = r.__treeNode.id
		if (r.__treeNode.parentId !== undefined) meta.parentId = r.__treeNode.parentId
		if (Array.isArray(r.__treeNode.childIds)) meta.childIds = [...r.__treeNode.childIds]
		if (r.__treeNode.childCount !== undefined) meta.childCount = r.__treeNode.childCount
		if (r.__treeNode.hasChildren !== undefined) meta.hasChildren = r.__treeNode.hasChildren
		if (r.__treeNode.isExpanded !== undefined) meta.isExpanded = r.__treeNode.isExpanded
		if (r.__treeNode.depth !== undefined) meta.depth = r.__treeNode.depth
		skeleton.__treeNode = meta
	}
	return skeleton as T
}

/**
 * Resolves a row's canonical identifier using explicit `idKey` or standard fallbacks (`id`, `_id`, `__treeNode.id`).
 */
export function extractVirtualRowId(row: unknown, idKey: string): unknown {
	if (!row || typeof row !== 'object') return undefined
	const r = row as IVirtualTreeRow
	return r[idKey] ?? r.id ?? r._id ?? r.__treeNode?.id
}

/**
 * Resolves a row's selection key, falling back to the raw row reference for primitive/keyless rows.
 */
export function resolveSelectionRowId(row: unknown, idKey: string): unknown {
	return extractVirtualRowId(row, idKey) ?? row
}

/**
 * Returns true when the given provider exposes hierarchical tree capabilities.
 */
export function isTreeDataProvider(dp: IDataProviderLike | null | undefined): boolean {
	return Boolean(dp && ('parentKey' in dp || typeof dp.toggleNode === 'function'))
}

function resolveTreeSourceRows<T = TDataRow>(
	dp: IDataProviderLike | null | undefined,
	fallbackRows: readonly T[]
): { rows: T[]; hasAllData: boolean } {
	const rawAll = dp ? unwrapRefLike(dp.allData) : undefined
	if (Array.isArray(rawAll) && rawAll.length > 0) {
		return { rows: rawAll as T[], hasAllData: true }
	}
	return { rows: Array.isArray(fallbackRows) ? [...fallbackRows] : [], hasAllData: false }
}

function mergeNodeMetadata<T = TDataRow>(existing: T, incoming: T): T {
	if (!existing || typeof existing !== 'object') return incoming
	if (!incoming || typeof incoming !== 'object') return existing
	const ex = existing as IVirtualTreeRow
	const inc = incoming as IVirtualTreeRow
	if (!ex.__treeNode && inc.__treeNode) {
		return { ...ex, __treeNode: inc.__treeNode } as unknown as T
	}
	if (inc.__treeNode && ex.__treeNode) {
		return { ...ex, ...inc, __treeNode: { ...ex.__treeNode, ...inc.__treeNode } } as unknown as T
	}
	return existing
}

/**
 * Builds an indexed tree graph from provider `allData` (if populated) or loaded `fallbackRows` + `extraRows`.
 */
export function buildTreeSelectionGraph<T = TDataRow>(
	dp: IDataProviderLike | null | undefined,
	fallbackRows: readonly T[],
	idKey: string,
	extraRows?: Iterable<T>
): ITreeSelectionGraph<T> {
	const isTree = isTreeDataProvider(dp)
	const parentKey = resolveTreeParentKey(dp)
	const { rows: primaryRows, hasAllData } = resolveTreeSourceRows(dp, fallbackRows)

	const orderedRows: T[] = []
	const rowIndexById = new Map<unknown, number>()
	const nodeById = new Map<unknown, T>()
	const parentById = new Map<unknown, unknown | null>()
	const childrenByParent = new Map<unknown, T[]>()
	const childIdsByParent = new Map<unknown, Set<unknown>>()

	if (!isTree) {
		return {
			isTree: false,
			hasAllData: false,
			parentKey,
			idKey,
			orderedRows,
			rowIndexById,
			nodeById,
			parentById,
			childrenByParent
		}
	}

	const registerRow = (row: T, recordInOrdered: boolean) => {
		if (!row || typeof row !== 'object') return
		const r = row as IVirtualTreeRow
		if (r.__skeleton || r.__error) return
		const id = extractVirtualRowId(row, idKey)
		if (id === null || id === undefined) return
		const pId = r.__treeNode?.parentId ?? r[parentKey] ?? null
		const alreadyRegistered = nodeById.has(id)
		const merged = alreadyRegistered ? mergeNodeMetadata(nodeById.get(id)!, row) : row
		nodeById.set(id, merged)

		if (recordInOrdered && !rowIndexById.has(id)) {
			rowIndexById.set(id, orderedRows.length)
			orderedRows.push(merged)
		} else if (alreadyRegistered && rowIndexById.has(id)) {
			orderedRows[rowIndexById.get(id)!] = merged
		}

		if (!parentById.has(id) || (pId !== null && pId !== undefined)) {
			parentById.set(id, pId ?? null)
		}

		if (pId !== null && pId !== undefined && pId !== id) {
			let set = childIdsByParent.get(pId)
			if (!set) {
				set = new Set<unknown>()
				childIdsByParent.set(pId, set)
				childrenByParent.set(pId, [])
			}
			const list = childrenByParent.get(pId)!
			if (!set.has(id)) {
				set.add(id)
				list.push(merged)
			} else {
				const idx = list.findIndex(item => extractVirtualRowId(item, idKey) === id)
				if (idx !== -1) list[idx] = merged
			}
		}
	}

	for (const r of primaryRows) registerRow(r, true)
	if (Array.isArray(fallbackRows)) {
		for (const r of fallbackRows) registerRow(r, !hasAllData)
	}
	if (extraRows) {
		for (const r of extraRows) registerRow(r, false)
	}

	return {
		isTree,
		hasAllData,
		parentKey,
		idKey,
		orderedRows,
		rowIndexById,
		nodeById,
		parentById,
		childrenByParent
	}
}

/**
 * Returns true if a tree node declares children that are not yet present in the loaded graph.
 */
export function hasDirectUnloadedChildren<T = TDataRow>(
	row: T,
	graph: ITreeSelectionGraph<T>,
	dp: IDataProviderLike | null | undefined,
	verifiedCompleteParents?: Set<unknown>
): boolean {
	if (!graph.isTree || !row || typeof row !== 'object') return false
	const id = extractVirtualRowId(row, graph.idKey)
	if (id === null || id === undefined) return false

	const resolved = (graph.nodeById.get(id) ?? row) as IVirtualTreeRow
	const meta = resolved?.__treeNode
	const loadedChildren = graph.childrenByParent.get(id) || []
	const provider = dp

	if (Array.isArray(meta?.childIds)) {
		return meta.childIds.some((cid: unknown) => !graph.nodeById.has(cid))
	}

	const expectedCount =
		typeof meta?.childCount === 'number'
			? meta.childCount
			: (typeof resolved?.childCount === 'number' ? resolved.childCount : undefined)
	if (expectedCount !== undefined) {
		return loadedChildren.length < expectedCount
	}

	const declaresChildren = Boolean(meta?.hasChildren ?? resolved?.hasChildren)
	if (!declaresChildren) return false

	if (graph.hasAllData) {
		const rawAll = provider ? unwrapRefLike(provider.allData) : undefined
		const rawLen = Array.isArray(rawAll) ? rawAll.length : 0
		const rc = typeof provider?.rowCount === 'number' ? provider.rowCount : unwrapRefLike(provider?.rowCount)
		if ((provider?.isBatchLoading || (typeof rc === 'number' && rc > rawLen)) && loadedChildren.length === 0) {
			return true
		}
		return false
	}

	if (loadedChildren.length === 0) return true
	if (verifiedCompleteParents?.has(id)) return false
	if (meta?.isExpanded === false) return true

	const rc = typeof provider?.rowCount === 'number' ? provider.rowCount : unwrapRefLike(provider?.rowCount)
	if (typeof rc !== 'number' || graph.orderedRows.length >= rc) return false

	const idx = graph.rowIndexById.get(id)
	const nodeDepth =
		typeof meta?.depth === 'number'
			? meta.depth
			: (typeof resolved?.depth === 'number' ? resolved.depth : undefined)
	if (idx !== undefined && nodeDepth !== undefined) {
		for (let k = idx + 1; k < graph.orderedRows.length; k++) {
			const nextRow = graph.orderedRows[k] as IVirtualTreeRow | undefined
			if (!nextRow || nextRow.__skeleton || nextRow.__error) return true
			const nextDepth = nextRow.__treeNode?.depth ?? nextRow.depth
			if (typeof nextDepth === 'number' && nextDepth <= nodeDepth) {
				return false
			}
		}
		return true
	}

	return false
}

/**
 * Creates a memoized evaluator returning `{ selected, indeterminate }` for any row in the dataset.
 */
export function createTreeSelectionEvaluator<T = TDataRow>(
	params: ICreateTreeSelectionEvaluatorParams<T>
): (row: T) => ITreeRowSelectionState {
	const { graph, dp, selectAllActive, selectedRowIds, unselectedRowIds, verifiedCompleteParents } = params
	const memo = new Map<unknown, ITreeRowSelectionState>()
	const visiting = new Set<unknown>()

	const evaluate = (row: T): ITreeRowSelectionState => {
		return evaluateInternal(row).state
	}

	const evaluateInternal = (row: T): { state: ITreeRowSelectionState; cycleTruncated: boolean } => {
		const r = row && typeof row === 'object' ? (row as IVirtualTreeRow) : undefined
		if (!row || (r && (r.__skeleton || r.__error))) {
			return { state: { selected: false, indeterminate: false }, cycleTruncated: false }
		}

		const id = extractVirtualRowId(row, graph.idKey)
		const key = id ?? row
		if (memo.has(key)) return { state: memo.get(key)!, cycleTruncated: false }
		if (visiting.has(key)) return { state: { selected: false, indeterminate: false }, cycleTruncated: true }

		const resolved = id !== null && id !== undefined ? (graph.nodeById.get(id) ?? row) : row
		const directSelected = selectAllActive
			? (!unselectedRowIds.has(key) && !unselectedRowIds.has(row) && !unselectedRowIds.has(resolved))
			: (selectedRowIds.has(key) || selectedRowIds.has(row) || selectedRowIds.has(resolved))

		if (!graph.isTree || id === null || id === undefined) {
			const flatState = { selected: directSelected, indeterminate: false }
			memo.set(key, flatState)
			return { state: flatState, cycleTruncated: false }
		}

		const children = graph.childrenByParent.get(id) || []
		if (children.length === 0) {
			const leafState = { selected: directSelected, indeterminate: false }
			memo.set(key, leafState)
			return { state: leafState, cycleTruncated: false }
		}

		visiting.add(key)
		let allSelected = true
		let anyActive = false
		let anyUnselected = false
		let evaluatedChildCount = 0
		let cycleTruncated = false

		for (const child of children) {
			const cKey = resolveSelectionRowId(child, graph.idKey)
			if (visiting.has(cKey)) {
				cycleTruncated = true
				continue
			}
			evaluatedChildCount++
			const childEval = evaluateInternal(child)
			if (childEval.cycleTruncated) cycleTruncated = true
			const cState = childEval.state
			if (!cState.selected) {
				allSelected = false
				anyUnselected = true
			}
			if (cState.selected || cState.indeterminate) {
				anyActive = true
			}
		}
		visiting.delete(key)

		if (evaluatedChildCount === 0) {
			const cycleLeafState = { selected: directSelected, indeterminate: false }
			return { state: cycleLeafState, cycleTruncated: true }
		}

		const hasUnloaded = hasDirectUnloadedChildren(resolved, graph, dp, verifiedCompleteParents)
		let result: ITreeRowSelectionState

		if (selectAllActive) {
			if (!hasUnloaded) {
				if (anyUnselected) {
					result = { selected: false, indeterminate: anyActive }
				} else {
					result = { selected: directSelected, indeterminate: false }
				}
			} else if (directSelected) {
				result = anyUnselected
					? { selected: false, indeterminate: true }
					: { selected: true, indeterminate: false }
			} else {
				result = anyActive
					? { selected: false, indeterminate: true }
					: { selected: false, indeterminate: false }
			}
		} else if (!hasUnloaded) {
			if (directSelected || allSelected) {
				result = { selected: true, indeterminate: false }
			} else if (anyActive) {
				result = { selected: false, indeterminate: true }
			} else {
				result = { selected: false, indeterminate: false }
			}
		} else if (directSelected) {
			result = anyUnselected
				? { selected: false, indeterminate: true }
				: { selected: true, indeterminate: false }
		} else if (anyActive) {
			result = { selected: false, indeterminate: true }
		} else {
			result = { selected: false, indeterminate: false }
		}

		if (!cycleTruncated) {
			memo.set(key, result)
		}
		return { state: result, cycleTruncated }
	}

	return evaluate
}

/**
 * Resolves all descendant rows (including the target root row) in a hierarchical dataset for cascade selection.
 */
export function getTreeBranchRows<T = TDataRow, TRow = T>(
	row: TRow,
	dp: IDataProviderLike | null | undefined,
	fallbackRows: readonly T[],
	idKey: string,
	graphOverride?: ITreeSelectionGraph<T>
): Array<T | TRow> {
	if (!isTreeDataProvider(dp)) {
		return [row]
	}
	const graph = graphOverride ?? buildTreeSelectionGraph(dp, fallbackRows, idKey)
	const rootId = extractVirtualRowId(row, idKey)
	if (rootId === null || rootId === undefined) return [row]

	const rootRow: T | TRow = graph.nodeById.get(rootId) ?? row
	const result: Array<T | TRow> = [rootRow]
	const visited = new Set<unknown>([rootId])
	const queue: unknown[] = [rootId]
	while (queue.length > 0) {
		const curr = queue.shift()
		for (const child of graph.childrenByParent.get(curr) || []) {
			const cId = extractVirtualRowId(child, idKey)
			if (cId !== null && cId !== undefined && !visited.has(cId)) {
				visited.add(cId)
				result.push(child)
				queue.push(cId)
			}
		}
	}
	return result
}

/**
 * Walks upward along parent references to collect ancestor node IDs for partial unselection cascades.
 */
export function getTreeAncestorIds<T = TDataRow, TRow = T>(
	row: TRow,
	dp: IDataProviderLike | null | undefined,
	fallbackRows: readonly T[],
	idKey: string,
	graphOverride?: ITreeSelectionGraph<T>
): unknown[] {
	if (!isTreeDataProvider(dp)) return []
	const graph = graphOverride ?? buildTreeSelectionGraph(dp, fallbackRows, idKey)
	const parentKey = graph.parentKey
	const ancestors: unknown[] = []
	const startId = extractVirtualRowId(row, idKey)
	const visited = new Set<unknown>([startId])
	const r = row && typeof row === 'object' ? (row as IVirtualTreeRow) : undefined
	let currParent: unknown = r?.__treeNode?.parentId ?? r?.[parentKey] ?? graph.parentById.get(startId) ?? null
	while (currParent !== null && currParent !== undefined && !visited.has(currParent)) {
		visited.add(currParent)
		ancestors.push(currParent)
		currParent = graph.parentById.get(currParent) ?? null
	}
	return ancestors
}

/**
 * Computes updated selection arrays and pending unloaded parent sets when toggling a row in flat or tree mode.
 */
export function computeNextTreeToggleState<T = TDataRow>(
	params: IComputeNextTreeToggleParams<T>
): IComputeNextTreeToggleResult<T> {
	const {
		row,
		graph,
		dp,
		idKey,
		selectAllActive,
		currentSelectedRows,
		currentUnselectedRows,
		selectedRowIds,
		unselectedRowIds,
		isCurrentlySelected,
		pendingSelectedParents,
		pendingUnselectedParents,
		verifiedCompleteParents
	} = params

	const provider = dp
	const rowId = resolveSelectionRowId(row, idKey)
	const branchRows = getTreeBranchRows(row, dp, graph.orderedRows, idKey, graph)
	const branchIdSet = new Set<unknown>([row, rowId, ...branchRows.map(b => resolveSelectionRowId(b, idKey))])
	const ancestorIds = getTreeAncestorIds(row, dp, graph.orderedRows, idKey, graph)

	if (selectAllActive) {
		if (isCurrentlySelected) {
			const existing = new Set(unselectedRowIds)
			const toAdd: T[] = []
			for (const b of branchRows) {
				const bId = resolveSelectionRowId(b, idKey)
				pendingSelectedParents.delete(bId)
				if (hasDirectUnloadedChildren(b, graph, dp, verifiedCompleteParents) || provider?.isBatchLoading) {
					pendingUnselectedParents.add(bId)
				}
				if (!existing.has(bId) && !existing.has(b)) {
					existing.add(bId)
					toAdd.push(b)
				}
			}
			for (const ancId of ancestorIds) {
				pendingSelectedParents.delete(ancId)
				if (!existing.has(ancId)) {
					existing.add(ancId)
					toAdd.push(graph.nodeById.get(ancId) ?? ({ [idKey]: ancId } as unknown as T))
				}
			}
			return { unselectedRows: [...currentUnselectedRows, ...toAdd] }
		}

		for (const bId of branchIdSet) {
			pendingUnselectedParents.delete(bId)
		}
		const remainingIds = new Set(unselectedRowIds)
		for (const b of branchRows) {
			remainingIds.delete(resolveSelectionRowId(b, idKey))
			remainingIds.delete(b)
		}
		remainingIds.delete(rowId)
		remainingIds.delete(row)

		const ancestorsToRestore = new Set<unknown>()
		for (const ancId of ancestorIds) {
			const ancNode = graph.nodeById.get(ancId)
			if (!ancNode) break
			if (pendingUnselectedParents.has(ancId) && hasDirectUnloadedChildren(ancNode, graph, dp, verifiedCompleteParents)) {
				break
			}
			const children = graph.childrenByParent.get(ancId) || []
			if (
				children.length > 0 &&
				children.every(c => !remainingIds.has(resolveSelectionRowId(c, idKey))) &&
				(!hasDirectUnloadedChildren(ancNode, graph, dp, verifiedCompleteParents) || !pendingUnselectedParents.has(ancId))
			) {
				ancestorsToRestore.add(ancId)
				remainingIds.delete(ancId)
				pendingUnselectedParents.delete(ancId)
			} else {
				break
			}
		}

		return {
			unselectedRows: currentUnselectedRows.filter((r: T) => {
				const rId = resolveSelectionRowId(r, idKey)
				return !branchIdSet.has(rId) && !branchIdSet.has(r) && !ancestorsToRestore.has(rId)
			})
		}
	}

	if (isCurrentlySelected) {
		const removeIds = new Set(branchIdSet)
		for (const bId of branchIdSet) pendingSelectedParents.delete(bId)
		for (const ancId of ancestorIds) {
			removeIds.add(ancId)
			pendingSelectedParents.delete(ancId)
		}
		return {
			selectedRows: currentSelectedRows.filter((r: T) => {
				const rId = resolveSelectionRowId(r, idKey)
				return !removeIds.has(rId) && !removeIds.has(r)
			})
		}
	}

	const existing = new Set(selectedRowIds)
	const toAdd: T[] = []
	for (const b of branchRows) {
		const bId = resolveSelectionRowId(b, idKey)
		pendingUnselectedParents.delete(bId)
		if (hasDirectUnloadedChildren(b, graph, dp, verifiedCompleteParents) || provider?.isBatchLoading) {
			pendingSelectedParents.add(bId)
		}
		if (!existing.has(bId) && !existing.has(b)) {
			existing.add(bId)
			toAdd.push(b)
		}
	}

	for (const ancId of ancestorIds) {
		const ancNode = graph.nodeById.get(ancId)
		if (!ancNode || hasDirectUnloadedChildren(ancNode, graph, dp, verifiedCompleteParents)) break
		const children = graph.childrenByParent.get(ancId) || []
		if (children.length > 0 && children.every(c => existing.has(resolveSelectionRowId(c, idKey)))) {
			if (!existing.has(ancId) && !existing.has(ancNode)) {
				existing.add(ancId)
				toAdd.push(ancNode)
			}
		} else {
			break
		}
	}

	return { selectedRows: [...currentSelectedRows, ...toAdd] }
}

/**
 * Builds a lookup set containing both extracted IDs and raw object references for selection membership checks.
 */
export function buildSelectionIdSet<T = unknown>(rows: T[] | undefined, idKey: string): Set<unknown> {
	const set = new Set<unknown>()
	for (const r of rows || []) {
		const rowRecord = r && typeof r === 'object' ? (r as Record<string, unknown>) : undefined
		const id = rowRecord?.[idKey] ?? rowRecord?.id ?? rowRecord?._id ?? r
		set.add(id)
		set.add(r)
	}
	return set
}

/**
 * Detects whether a cell value carries an encrypted payload envelope or provider ciphertext format.
 */
export function detectEncryptedCellValue(
	val: unknown,
	rawProvider: IDataProviderLike | null | undefined
): boolean {
	if (!val || typeof val !== 'object') return false
	if ((val as { __encrypted?: unknown }).__encrypted === true) return true
	const cipher = rawProvider?.cipherProvider
	if (cipher && typeof cipher.isEncrypted === 'function') {
		return cipher.isEncrypted(val)
	}
	return typeof isEncrypted === 'function' ? isEncrypted(val) : false
}

/**
 * Computes next `selectedRows` array when toggling select-all in page-scoped mode.
 */
export function computePageScopedSelectAllRows<T = TDataRow>(
	datasetItems: T[],
	currentSelected: T[],
	selectedRowIds: Set<unknown>,
	dp: IDataProviderLike | null | undefined,
	idKey: string,
	allSelected: boolean,
	graphOverride?: ITreeSelectionGraph<T>,
	verifiedCompleteParents?: Set<unknown>
): T[] {
	const graph = graphOverride ?? buildTreeSelectionGraph(dp, datasetItems, idKey)
	if (allSelected) {
		const pageIdSet = new Set<unknown>()
		for (const r of datasetItems) {
			for (const b of getTreeBranchRows(r, dp, datasetItems, idKey, graph)) {
				pageIdSet.add(resolveSelectionRowId(b, idKey))
			}
			for (const ancId of getTreeAncestorIds(r, dp, datasetItems, idKey, graph)) {
				pageIdSet.add(ancId)
			}
		}
		return currentSelected.filter((r: T) => {
			const id = resolveSelectionRowId(r, idKey)
			return !pageIdSet.has(id) && !pageIdSet.has(r)
		})
	}

	const existingIds = new Set(selectedRowIds)
	const toAdd: T[] = []
	for (const r of datasetItems) {
		for (const item of getTreeBranchRows(r, dp, datasetItems, idKey, graph)) {
			const id = resolveSelectionRowId(item, idKey)
			if (!existingIds.has(id) && !existingIds.has(item)) {
				existingIds.add(id)
				toAdd.push(item)
			}
		}
	}
	if (graph.isTree) {
		for (const r of datasetItems) {
			for (const ancId of getTreeAncestorIds(r, dp, datasetItems, idKey, graph)) {
				const ancNode = graph.nodeById.get(ancId)
				if (!ancNode || hasDirectUnloadedChildren(ancNode, graph, dp, verifiedCompleteParents)) break
				const children = graph.childrenByParent.get(ancId) || []
				if (children.length > 0 && children.every(c => existingIds.has(resolveSelectionRowId(c, idKey)))) {
					if (!existingIds.has(ancId) && !existingIds.has(ancNode)) {
						existingIds.add(ancId)
						toAdd.push(ancNode)
					}
				} else {
					break
				}
			}
		}
	}
	return [...currentSelected, ...toAdd]
}

