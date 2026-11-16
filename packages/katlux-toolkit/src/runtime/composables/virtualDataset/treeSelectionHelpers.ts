import { unref } from 'vue'
import { isEncrypted } from '@katlux/providers'

/**
 * Resolves a row's canonical identifier using explicit `idKey` or standard fallbacks (`id`, `_id`, `__treeNode.id`).
 */
export function extractVirtualRowId(row: any, idKey: string): any {
	return row?.[idKey] ?? row?.id ?? row?._id ?? row?.__treeNode?.id
}

/**
 * Resolves all descendant rows (including the target root row) in a hierarchical dataset for cascade selection.
 */
export function getTreeBranchRows(row: any, dp: any, fallbackRows: any[], idKey: string): any[] {
	if (!dp || (!('parentKey' in dp) && typeof dp.toggleNode !== 'function')) {
		return [row]
	}
	const parentKey = dp.parentKey || 'parentId'
	const sourceRows: any[] = unref(dp.allData) || fallbackRows || []
	const rootId = extractVirtualRowId(row, idKey)
	if (rootId === null || rootId === undefined) return [row]

	const childrenByParent = new Map<any, any[]>()
	for (const r of sourceRows) {
		const pId = r?.__treeNode?.parentId ?? r?.[parentKey]
		if (pId === null || pId === undefined) continue
		let list = childrenByParent.get(pId)
		if (!list) {
			list = []
			childrenByParent.set(pId, list)
		}
		list.push(r)
	}

	const result: any[] = [row]
	const visited = new Set<any>([rootId])
	const queue: any[] = [rootId]
	while (queue.length > 0) {
		const curr = queue.shift()
		for (const child of childrenByParent.get(curr) || []) {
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
export function getTreeAncestorIds(row: any, dp: any, fallbackRows: any[], idKey: string): any[] {
	if (!dp || (!('parentKey' in dp) && typeof dp.toggleNode !== 'function')) return []
	const parentKey = dp.parentKey || 'parentId'
	const sourceRows: any[] = unref(dp.allData) || fallbackRows || []
	const parentById = new Map<any, any>()
	for (const r of sourceRows) {
		const id = extractVirtualRowId(r, idKey)
		if (id !== null && id !== undefined) parentById.set(id, r?.__treeNode?.parentId ?? r?.[parentKey] ?? null)
	}

	const ancestors: any[] = []
	const startId = extractVirtualRowId(row, idKey)
	const visited = new Set<any>([startId])
	let currParent = row?.__treeNode?.parentId ?? row?.[parentKey] ?? parentById.get(startId) ?? null
	while (currParent !== null && currParent !== undefined && !visited.has(currParent)) {
		visited.add(currParent)
		ancestors.push(currParent)
		currParent = parentById.get(currParent) ?? null
	}
	return ancestors
}

/**
 * Builds a lookup set containing both extracted IDs and raw object references for selection membership checks.
 */
export function buildSelectionIdSet(rows: any[] | undefined, idKey: string): Set<any> {
	const set = new Set<any>()
	for (const r of rows || []) {
		const id = r?.[idKey] ?? r?.id ?? r?._id ?? r
		set.add(id)
		set.add(r)
	}
	return set
}

/**
 * Detects whether a cell value carries an encrypted payload envelope or provider ciphertext format.
 */
export function detectEncryptedCellValue(val: any, rawProvider: any): boolean {
	if (!val || typeof val !== 'object') return false
	if (val.__encrypted === true) return true
	const cipher = rawProvider?.cipherProvider
	if (cipher && typeof cipher.isEncrypted === 'function') {
		return cipher.isEncrypted(val)
	}
	return typeof isEncrypted === 'function' ? isEncrypted(val) : false
}

/**
 * Computes next `selectedRows` array when toggling select-all in page-scoped mode.
 */
export function computePageScopedSelectAllRows(
	datasetItems: any[],
	currentSelected: any[],
	selectedRowIds: Set<any>,
	dp: any,
	idKey: string,
	allSelected: boolean
): any[] {
	if (allSelected) {
		const pageIdSet = new Set(
			datasetItems.flatMap((r: any) =>
				getTreeBranchRows(r, dp, datasetItems, idKey).map((b: any) => b?.[idKey] ?? b?.id ?? b?._id ?? b)
			)
		)
		return currentSelected.filter((r: any) => {
			const id = r?.[idKey] ?? r?.id ?? r?._id ?? r
			return !pageIdSet.has(id) && !pageIdSet.has(r)
		})
	}

	const existingIds = new Set(selectedRowIds)
	const toAdd: any[] = []
	for (const r of datasetItems) {
		for (const item of getTreeBranchRows(r, dp, datasetItems, idKey)) {
			const id = item?.[idKey] ?? item?.id ?? item?._id ?? item
			if (!existingIds.has(id) && !existingIds.has(item)) {
				existingIds.add(id)
				toAdd.push(item)
			}
		}
	}
	return [...currentSelected, ...toAdd]
}

