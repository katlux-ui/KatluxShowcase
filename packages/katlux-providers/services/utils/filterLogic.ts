import type { TDataRow, IDataFilter } from '../types'
import { EDataFilterOperator } from '../types'

export const compareIn = (rowValue: any, filterValue: any): boolean => {
	if (typeof rowValue === 'string' && typeof filterValue === 'string') {
		return rowValue.toLowerCase().includes(filterValue.toLowerCase())
	}
	return false
}

export const compareEqual = (rowValue: any, filterValue: any): boolean => {
	if (typeof rowValue === 'string' && typeof filterValue === 'string') {
		return rowValue.toLowerCase() == filterValue.toLowerCase()
	}
	if (typeof rowValue === 'number' && typeof filterValue === 'number') {
		return rowValue === filterValue
	}
	if (typeof rowValue === 'boolean' && typeof filterValue === 'boolean') {
		return rowValue === filterValue
	}
	return rowValue === filterValue
}

export const compareValues = (rowValue: any, filterValue: any): number => {
	if (rowValue == null || filterValue == null) {
		return rowValue == null ? -1 : 1
	}
	if (typeof rowValue === 'string' && typeof filterValue === 'string') {
		return rowValue.localeCompare(filterValue)
	}
	if (typeof rowValue === 'number' && typeof filterValue === 'number') {
		return rowValue - filterValue
	}
	return String(rowValue).localeCompare(String(filterValue))
}

export const compareAnd = (row: TDataRow, nested: any): boolean => {
	if (!nested) return true
	const subFilters: any[] = Array.isArray(nested)
		? nested
		: (typeof nested === 'object' ? Object.values(nested) : [])
	const len = subFilters.length
	for (let i = 0; i < len; i++) {
		const f = subFilters[i]
		if (f && typeof f === 'object' && 'operator' in f && 'field' in f) {
			const active = (f as any).active !== false
			if (active && !evaluateFilter(f, row)) {
				return false
			}
		}
	}
	return true
}

export const compareOr = (row: TDataRow, nested: any): boolean => {
	if (!nested) return true
	const subFilters: any[] = Array.isArray(nested)
		? nested
		: (typeof nested === 'object' ? Object.values(nested) : [])
	const len = subFilters.length
	let hasActive = false
	for (let i = 0; i < len; i++) {
		const f = subFilters[i]
		if (f && typeof f === 'object' && 'operator' in f && 'field' in f) {
			const active = (f as any).active !== false
			if (active) {
				hasActive = true
				if (evaluateFilter(f, row)) {
					return true
				}
			}
		}
	}
	return !hasActive
}

export const applyOperator = (operator: string, rowValue: any, filterValue: any): boolean => {
	switch (operator) {
		case EDataFilterOperator.And:
			return compareAnd(rowValue as TDataRow, filterValue)
		case EDataFilterOperator.Or:
			return compareOr(rowValue as TDataRow, filterValue)
		case EDataFilterOperator.Nand:
			return !compareAnd(rowValue as TDataRow, filterValue)
		case EDataFilterOperator.Nor:
			return !compareOr(rowValue as TDataRow, filterValue)
		case EDataFilterOperator.Equal:
			return compareEqual(rowValue, filterValue)
		case EDataFilterOperator.NotEqual:
			return !compareEqual(rowValue, filterValue)
		case EDataFilterOperator.GreaterThan:
			return compareValues(rowValue, filterValue) > 0
		case EDataFilterOperator.LessThan:
			return compareValues(rowValue, filterValue) < 0
		case EDataFilterOperator.GreaterThanOrEqual:
			return compareValues(rowValue, filterValue) >= 0
		case EDataFilterOperator.LessThanOrEqual:
			return compareValues(rowValue, filterValue) <= 0
		case EDataFilterOperator.In:
			return compareIn(rowValue, filterValue)
		case EDataFilterOperator.NotIn:
			return !compareIn(rowValue, filterValue)
		default:
			return compareEqual(rowValue, filterValue)
	}
}

export const evaluateFilter = (filter: IDataFilter, row: TDataRow): boolean => {
	if (!filter || !filter.operator || filter.active === false) return true

	const op = filter.operator
	if (
		op === EDataFilterOperator.And ||
		op === EDataFilterOperator.Or ||
		op === EDataFilterOperator.Nand ||
		op === EDataFilterOperator.Nor
	) {
		return applyOperator(op, row, filter.field)
	}

	if (filter.field && typeof filter.field === 'object' && 'operator' in filter.field && 'field' in filter.field) {
		return evaluateFilter(filter.field as IDataFilter, row)
	}

	const field = filter.field as Record<string, any>
	if (!field || typeof field !== 'object') return true

	// Zero-allocation iteration: for...in loop directly inspects properties without creating keys arrays
	for (const key in field) {
		if (Object.prototype.hasOwnProperty.call(field, key)) {
			const filterValue = field[key]
			const rowValue = row ? row[key] : undefined
			if (!applyOperator(op, rowValue, filterValue)) {
				return false
			}
		}
	}
	return true
}

export const filterTreeData = (
	nodes: any[],
	filter: IDataFilter,
	options: { idKey: string; parentKey: string }
): { visibleNodes: any[]; expandedNodes: Set<string | number> } => {
	const { idKey, parentKey } = options
	const nodeMap = new Map(nodes.map(node => [node[idKey], node]))

	const childrenMap = new Map<string | number, any[]>()
	nodes.forEach(node => {
		const pId = node[parentKey]
		if (pId != null) {
			if (!childrenMap.has(pId)) {
				childrenMap.set(pId, [])
			}
			childrenMap.get(pId)!.push(node)
		}
	})

	const matchingNodeIds = new Set<string | number>()
	const expandedNodes = new Set<string | number>()
	const visibleNodeIds = new Set<string | number>()

	nodes.forEach(node => {
		const evalRow = node.data ? { ...node.data, ...node } : node
		if (evaluateFilter(filter, evalRow)) {
			matchingNodeIds.add(node[idKey])
		}
	})

	const addDescendants = (nodeId: string | number) => {
		const children = childrenMap.get(nodeId)
		if (children && children.length > 0) {
			expandedNodes.add(nodeId)
			children.forEach(child => {
				visibleNodeIds.add(child[idKey])
				addDescendants(child[idKey])
			})
		}
	}

	matchingNodeIds.forEach(id => {
		visibleNodeIds.add(id)
		addDescendants(id)

		let currentId: string | number | null = id
		while (currentId != null) {
			visibleNodeIds.add(currentId)
			const node = nodeMap.get(currentId)
			if (node) {
				if (node[parentKey] != null) {
					expandedNodes.add(node[parentKey])
					currentId = node[parentKey]
				} else {
					currentId = null
				}
			} else {
				break
			}
		}
	})

	const visibleNodes = nodes.filter(node => visibleNodeIds.has(node[idKey]))
	return { visibleNodes, expandedNodes }
}

export const filterData = (
	data: any[],
	filter: IDataFilter,
	options?: {
		treeOptions?: {
			idKey: string
			parentKey: string
		}
		rowEvaluator?: (row: any) => boolean
	}
): { results: any[]; expandedNodes?: Set<string | number> } => {
	if (!filter || !filter.active) {
		return { results: [...data] }
	}

	if (options?.treeOptions) {
		const { visibleNodes, expandedNodes } = filterTreeData(
			data,
			filter,
			options.treeOptions
		)
		return { results: visibleNodes, expandedNodes }
	}

	const len = data.length
	const results: any[] = []
	const evaluator = options?.rowEvaluator
		? options.rowEvaluator
		: (item: any) => evaluateFilter(filter, item)

	for (let i = 0; i < len; i++) {
		if (evaluator(data[i])) {
			results.push(data[i])
		}
	}
	return { results }
}

export const useFilterLogic = () => {
	return {
		evaluateFilter,
		filterTreeData,
		filterData
	}
}
