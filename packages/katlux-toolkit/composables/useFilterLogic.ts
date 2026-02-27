import type { TDataRow, IDataFilter } from '@katlux/providers/services/types.ts'
import { EDataFilterOperator } from '@katlux/providers/services/types.ts'

export const useFilterLogic = () => {

	const evaluateFilter = (filter: IDataFilter, row: TDataRow): boolean => {
		// If this is a logical operator, delegate to applyOperator with the whole row and nested filters
		if (
			filter.operator === EDataFilterOperator.And ||
			filter.operator === EDataFilterOperator.Or ||
			filter.operator === EDataFilterOperator.Nand ||
			filter.operator === EDataFilterOperator.Nor
		) {
			return !filter.active || applyOperator(filter.operator, row, filter.field)
		}

		// Handle nested single filter (unary nesting)
		if ('operator' in filter.field && 'field' in filter.field) {
			return !filter.active || evaluateFilter(filter.field as IDataFilter, row)
		}

		// Handle field filters
		const field = filter.field as TDataRow
		const fieldKeys = Object.keys(field)

		/*Later on we will implement searching algoritms. Selective or check sort and then apply */
		return !filter.active || fieldKeys.every((key) => {
			const filterValue = field[key]
			const rowValue = row[key]
			return applyOperator(filter.operator, rowValue, filterValue)
		})
	}

	const applyOperator = (operator: string, rowValue: any, filterValue: any): boolean => {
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

	const compareAnd = (row: TDataRow, nested: any): boolean => {
		const subFilters: any[] = Array.isArray(nested)
			? nested
			: (nested && typeof nested === 'object' ? Object.values(nested) : [])
		const validFilters: IDataFilter[] = subFilters
			.filter((f: any) => f && typeof f === 'object' && 'operator' in f && 'field' in f) as IDataFilter[]
		if (validFilters.length === 0) return true
		return validFilters.every((f) => {
			const active = (f as any).active !== false
			return active ? evaluateFilter(f, row) : true
		})
	}

	const compareOr = (row: TDataRow, nested: any): boolean => {
		const subFilters: any[] = Array.isArray(nested)
			? nested
			: (nested && typeof nested === 'object' ? Object.values(nested) : [])
		const validFilters: IDataFilter[] = subFilters
			.filter((f: any) => f && typeof f === 'object' && 'operator' in f && 'field' in f) as IDataFilter[]

		const activeFilters = validFilters.filter(f => f.active !== false)

		if (activeFilters.length === 0) return true

		return activeFilters.some((f) => {
			return evaluateFilter(f, row)
		})
	}
	const compareIn = (rowValue: any, filterValue: any): boolean => {
		if (typeof rowValue === 'string' && typeof filterValue === 'string') {
			return rowValue.toLowerCase().includes(filterValue.toLowerCase())
		}
		return false
	}
	const compareEqual = (rowValue: any, filterValue: any): boolean => {
		// Handle string comparison (case-insensitive, contains)
		if (typeof rowValue === 'string' && typeof filterValue === 'string') {
			return rowValue.toLowerCase() == filterValue.toLowerCase()
		}
		// Handle numeric comparison
		if (typeof rowValue === 'number' && typeof filterValue === 'number') {
			return rowValue === filterValue
		}
		// Handle boolean comparison
		if (typeof rowValue === 'boolean' && typeof filterValue === 'boolean') {
			return rowValue === filterValue
		}
		// Fallback to strict equality
		return rowValue === filterValue
	}

	const compareValues = (rowValue: any, filterValue: any): number => {
		// Handle null/undefined
		if (rowValue == null || filterValue == null) {
			return rowValue == null ? -1 : 1
		}

		// Handle strings
		if (typeof rowValue === 'string' && typeof filterValue === 'string') {
			return rowValue.localeCompare(filterValue)
		}

		// Handle numbers
		if (typeof rowValue === 'number' && typeof filterValue === 'number') {
			return rowValue - filterValue
		}

		// Fallback: convert to string and compare
		return String(rowValue).localeCompare(String(filterValue))
	}

	const filterTreeData = (
		nodes: any[],
		filter: IDataFilter,
		options: { idKey: string; parentKey: string }
	): { visibleNodes: any[]; expandedNodes: Set<string | number> } => {
		const { idKey, parentKey } = options
		const nodeMap = new Map(nodes.map(node => [node[idKey], node]))

		// Build children map for descendant traversal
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

		// First pass: Find directly matching nodes
		nodes.forEach(node => {
			// Strategy: Flatten for evaluation
			const evalRow = node.data ? { ...node.data, ...node } : node

			if (evaluateFilter(filter, evalRow)) {
				matchingNodeIds.add(node[idKey])
			}
		})

		// Helper to add descendants recursively
		const addDescendants = (nodeId: string | number) => {
			const children = childrenMap.get(nodeId)
			if (children && children.length > 0) {
				expandedNodes.add(nodeId) // Expand parent to show children
				children.forEach(child => {
					visibleNodeIds.add(child[idKey])
					addDescendants(child[idKey])
				})
			}
		}

		// Second pass: Include ancestors and descendants of matching nodes
		matchingNodeIds.forEach(id => {

			// 1. All descendants
			visibleNodeIds.add(id)
			addDescendants(id)

			// 2. All ancestors
			let currentId: string | number | null = id
			while (currentId != null) {
				visibleNodeIds.add(currentId)
				const node = nodeMap.get(currentId)
				if (node) {
					// Expand parent if it exists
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

		// Return filtered nodes in original order
		const visibleNodes = nodes.filter(node => visibleNodeIds.has(node[idKey]))

		return {
			visibleNodes,
			expandedNodes
		}
	}

	const filterData = (
		data: any[],
		filter: IDataFilter,
		options?: {
			treeOptions?: {
				idKey: string
				parentKey: string
			}
		}
	): { results: any[]; expandedNodes?: Set<string | number> } => {
		if (options?.treeOptions) {
			const { visibleNodes, expandedNodes } = filterTreeData(
				data,
				filter,
				options.treeOptions
			)
			return { results: visibleNodes, expandedNodes }
		}

		const results = data.filter((row) => evaluateFilter(filter, row))
		return { results }
	}

	return {
		evaluateFilter,
		filterTreeData,
		filterData,
	}
}