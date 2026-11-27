import type { TDataRow, IDataFilter } from '../types'
import { EDataFilterOperator } from '../types'
import { normalizeFilterValue, foldAscii, type INormalizeOptions } from './normalization'
import { parseNumericValue } from './numericParsing'

/**
 * Detects whether an arbitrary value is an encrypted payload envelope.
 */
export const isEncryptedPayload = (payload: any): boolean => {
	if (!payload || typeof payload !== 'object') return false
	return payload.__encrypted === true
}

/**
 * Recursively extracts all target field names referenced by an active filter.
 */
export const extractFilterFieldNames = (filter: any): string[] => {
	if (!filter || typeof filter !== 'object') return []
	const fields = new Set<string>()
	const walk = (f: any) => {
		if (!f || typeof f !== 'object') return
		if (Array.isArray(f.and)) f.and.forEach(walk)
		if (Array.isArray(f.or)) f.or.forEach(walk)
		if (Array.isArray(f.nand)) f.nand.forEach(walk)
		if (Array.isArray(f.nor)) f.nor.forEach(walk)
		if (f.not && typeof f.not === 'object') walk(f.not)
		if (Array.isArray(f.field)) {
			f.field.forEach(walk)
		} else if (f.field && typeof f.field === 'object') {
			if ('operator' in f.field || 'and' in f.field || 'or' in f.field || 'nand' in f.field || 'nor' in f.field || 'not' in f.field) {
				walk(f.field)
			} else {
				Object.keys(f.field).forEach(k => fields.add(k))
			}
		} else if (typeof f.field === 'string') {
			fields.add(f.field)
		} else {
			Object.keys(f).filter(k => k !== 'operator' && k !== 'active').forEach(k => fields.add(k))
		}
	}
	walk(filter)
	return Array.from(fields)
}

/**
 * Checks substring containment (`needle` in `haystack`) using shared normalization.
 */
export const compareContains = (rowValue: any, filterValue: any, options?: INormalizeOptions): boolean => {
	if (filterValue === null || filterValue === undefined || filterValue === '') {
		return true
	}
	if (rowValue === null || rowValue === undefined) {
		return false
	}
	if (isEncryptedPayload(rowValue) || isEncryptedPayload(filterValue)) {
		return false
	}
	if (Array.isArray(rowValue)) {
		return rowValue.some(item => compareContains(item, filterValue, options))
	}
	if (Array.isArray(filterValue)) {
		return filterValue.some(item => compareContains(rowValue, item, options))
	}
	const normRow = normalizeFilterValue(rowValue, options)
	const normFilter = normalizeFilterValue(filterValue, options)
	return normRow.includes(normFilter)
}

/**
 * Standard set membership check (`val IN [a, b, c]`).
 */
export const compareIn = (rowValue: any, filterValue: any, options?: INormalizeOptions): boolean => {
	if (filterValue === null || filterValue === undefined) {
		return false
	}
	if (isEncryptedPayload(rowValue)) {
		return false
	}
	if (Array.isArray(filterValue)) {
		if (Array.isArray(rowValue)) {
			return rowValue.some(r => filterValue.some(f => compareEqual(r, f, options)))
		}
		return filterValue.some(f => compareEqual(rowValue, f, options))
	}
	if (filterValue instanceof Set) {
		if (Array.isArray(rowValue)) {
			return rowValue.some(r => filterValue.has(r))
		}
		if (filterValue.has(rowValue)) return true
		for (const item of filterValue) {
			if (compareEqual(rowValue, item, options)) return true
		}
		return false
	}
	if (typeof filterValue === 'string') {
		return compareContains(rowValue, filterValue, options)
	}
	if (Array.isArray(rowValue)) {
		return rowValue.some(r => compareEqual(r, filterValue, options))
	}
	return compareEqual(rowValue, filterValue, options)
}

export const compareEqual = (rowValue: any, filterValue: any, options?: INormalizeOptions): boolean => {
	if (isEncryptedPayload(rowValue) || isEncryptedPayload(filterValue)) {
		return false
	}
	if (rowValue === filterValue) return true
	if (rowValue == null || filterValue == null) return rowValue === filterValue

	if (typeof rowValue === 'string' && typeof filterValue === 'string') {
		return normalizeFilterValue(rowValue, options) === normalizeFilterValue(filterValue, options)
	}
	if (typeof rowValue === 'number' && typeof filterValue === 'number') {
		return rowValue === filterValue
	}
	if (typeof rowValue === 'boolean' && typeof filterValue === 'boolean') {
		return rowValue === filterValue
	}
	if (typeof rowValue === 'string' || typeof filterValue === 'string') {
		return normalizeFilterValue(rowValue, options) === normalizeFilterValue(filterValue, options)
	}
	return rowValue === filterValue
}

const toComparableNumber = (val: any): number | null => {
	if (val === null || val === undefined) return null
	if (val instanceof Date) {
		const ms = val.getTime()
		return Number.isNaN(ms) ? null : ms
	}
	// 1. Unified numeric parsing (numbers, currency strings, US/EU separators, scientific notation)
	const num = parseNumericValue(val)
	if (num !== null) {
		return num
	}
	if (typeof val === 'string') {
		const trimmed = val.trim()
		if (!trimmed) return null
		// 2. ISO Date string (e.g. "2026-11-11", "2026-11-11 00:30:00", "2026-11-11T00:00:00.000Z")
		const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?)?$/)
		if (isoMatch) {
			const [, datePart, timePart, tzPart] = isoMatch
			const isoNormalized = timePart
				? `${datePart}T${timePart}${tzPart || 'Z'}`
				: `${datePart}T00:00:00Z`
			const ms = Date.parse(isoNormalized)
			if (!Number.isNaN(ms)) {
				return ms
			}
		}
	}
	return null
}

export const compareValues = (rowValue: any, filterValue: any, options?: INormalizeOptions): number => {
	if (isEncryptedPayload(rowValue) || isEncryptedPayload(filterValue)) {
		return 0
	}
	if (rowValue === filterValue) {
		return 0
	}
	if (rowValue == null || filterValue == null) {
		return rowValue == null ? -1 : 1
	}

	const numRow = toComparableNumber(rowValue)
	const numFilter = toComparableNumber(filterValue)

	if (numRow !== null && numFilter !== null) {
		return numRow < numFilter ? -1 : numRow > numFilter ? 1 : 0
	}

	if (typeof rowValue === 'string' && typeof filterValue === 'string') {
		const normRow = normalizeFilterValue(rowValue, options)
		const normFilter = normalizeFilterValue(filterValue, options)
		return normRow.localeCompare(normFilter, options?.locale)
	}

	return String(rowValue).localeCompare(String(filterValue), options?.locale)
}

export const compareAnd = (row: TDataRow, nested: any, options?: INormalizeOptions): boolean => {
	if (!nested) return true
	const subFilters: any[] = Array.isArray(nested)
		? nested
		: (typeof nested === 'object' ? Object.values(nested) : [])
	const len = subFilters.length
	for (let i = 0; i < len; i++) {
		const f = subFilters[i]
		if (f && typeof f === 'object') {
			const active = (f as any).active !== false
			if (active && !evaluateFilter(f, row, options)) {
				return false
			}
		}
	}
	return true
}

export const compareOr = (row: TDataRow, nested: any, options?: INormalizeOptions): boolean => {
	if (!nested) return true
	const subFilters: any[] = Array.isArray(nested)
		? nested
		: (typeof nested === 'object' ? Object.values(nested) : [])
	const len = subFilters.length
	let hasActive = false
	for (let i = 0; i < len; i++) {
		const f = subFilters[i]
		if (f && typeof f === 'object') {
			const active = (f as any).active !== false
			if (active) {
				hasActive = true
				if (evaluateFilter(f, row, options)) {
					return true
				}
			}
		}
	}
	return !hasActive
}

export const applyOperator = (
	operator: string,
	rowValue: any,
	filterValue: any,
	options?: INormalizeOptions
): boolean => {
	switch (operator) {
		case EDataFilterOperator.And:
			return compareAnd(rowValue as TDataRow, filterValue, options)
		case EDataFilterOperator.Or:
			return compareOr(rowValue as TDataRow, filterValue, options)
		case EDataFilterOperator.Nand:
			return !compareAnd(rowValue as TDataRow, filterValue, options)
		case EDataFilterOperator.Nor:
			return !compareOr(rowValue as TDataRow, filterValue, options)
		case EDataFilterOperator.Equal:
			return compareEqual(rowValue, filterValue, options)
		case EDataFilterOperator.NotEqual:
			return !compareEqual(rowValue, filterValue, options)
		case EDataFilterOperator.GreaterThan:
			return compareValues(rowValue, filterValue, options) > 0
		case EDataFilterOperator.LessThan:
			return compareValues(rowValue, filterValue, options) < 0
		case EDataFilterOperator.GreaterThanOrEqual:
			return compareValues(rowValue, filterValue, options) >= 0
		case EDataFilterOperator.LessThanOrEqual:
			return compareValues(rowValue, filterValue, options) <= 0
		case EDataFilterOperator.Between: {
			if (rowValue === null || rowValue === undefined || isEncryptedPayload(rowValue)) {
				return false
			}
			if (Array.isArray(filterValue)) {
				const [min, max] = filterValue
				const hasMin = min !== null && min !== undefined
				const hasMax = max !== null && max !== undefined
				if (hasMin && hasMax) {
					return compareValues(rowValue, min, options) >= 0 && compareValues(rowValue, max, options) <= 0
				}
				if (hasMin) {
					return compareValues(rowValue, min, options) >= 0
				}
				if (hasMax) {
					return compareValues(rowValue, max, options) <= 0
				}
				return true
			}
			if (filterValue && typeof filterValue === 'object') {
				const min = (filterValue as any).min ?? (filterValue as any).from ?? (filterValue as any).start
				const max = (filterValue as any).max ?? (filterValue as any).to ?? (filterValue as any).end
				const hasMin = min !== null && min !== undefined
				const hasMax = max !== null && max !== undefined
				if (hasMin && hasMax) {
					return compareValues(rowValue, min, options) >= 0 && compareValues(rowValue, max, options) <= 0
				}
				if (hasMin) {
					return compareValues(rowValue, min, options) >= 0
				}
				if (hasMax) {
					return compareValues(rowValue, max, options) <= 0
				}
			}
			return false
		}
		case EDataFilterOperator.In:
			return compareIn(rowValue, filterValue, options)
		case EDataFilterOperator.NotIn:
			return !compareIn(rowValue, filterValue, options)
		case EDataFilterOperator.Contains:
		case EDataFilterOperator.Like:
			return compareContains(rowValue, filterValue, options)
		default:
			return compareEqual(rowValue, filterValue, options)
	}
}

/**
 * Normalizes standard and shorthand filter structures into a canonical IDataFilter tree.
 */
export const normalizeFilter = (filter: any): IDataFilter | null => {
	if (!filter || typeof filter !== 'object') return null
	if (filter.active === false) return null

	// Compound shorthands: { and: [...] }, { or: [...] }, { nand: [...] }, { nor: [...] }
	if (Array.isArray(filter.and)) {
		return {
			operator: EDataFilterOperator.And,
			field: filter.and.map(normalizeFilter).filter(Boolean) as IDataFilter[],
			active: filter.active !== false
		}
	}
	if (Array.isArray(filter.or)) {
		return {
			operator: EDataFilterOperator.Or,
			field: filter.or.map(normalizeFilter).filter(Boolean) as IDataFilter[],
			active: filter.active !== false
		}
	}
	if (Array.isArray(filter.nand)) {
		return {
			operator: EDataFilterOperator.Nand,
			field: filter.nand.map(normalizeFilter).filter(Boolean) as IDataFilter[],
			active: filter.active !== false
		}
	}
	if (Array.isArray(filter.nor)) {
		return {
			operator: EDataFilterOperator.Nor,
			field: filter.nor.map(normalizeFilter).filter(Boolean) as IDataFilter[],
			active: filter.active !== false
		}
	}
	if (filter.not && typeof filter.not === 'object') {
		const normChild = normalizeFilter(filter.not)
		if (!normChild) return null
		return {
			operator: 'not' as any,
			field: normChild,
			active: filter.active !== false
		}
	}

	// Filter with operator
	if (filter.operator) {
		const op = filter.operator
		if (typeof op === 'string' && op.toLowerCase().trim() === 'not') {
			const normChild = normalizeFilter(filter.field)
			if (!normChild) return null
			return {
				operator: 'not' as any,
				field: normChild,
				active: filter.active !== false
			}
		}
		if (
			op === EDataFilterOperator.And ||
			op === EDataFilterOperator.Or ||
			op === EDataFilterOperator.Nand ||
			op === EDataFilterOperator.Nor
		) {
			const subFilters: any[] = Array.isArray(filter.field)
				? filter.field
				: (filter.field && typeof filter.field === 'object' ? Object.values(filter.field) : [])
			return {
				operator: op as EDataFilterOperator,
				field: subFilters.map(normalizeFilter).filter(Boolean) as IDataFilter[],
				active: filter.active !== false
			}
		}

		if (
			filter.field &&
			typeof filter.field === 'object' &&
			(
				'operator' in filter.field ||
				EDataFilterOperator.And in filter.field ||
				EDataFilterOperator.Or in filter.field ||
				EDataFilterOperator.Nand in filter.field ||
				EDataFilterOperator.Nor in filter.field ||
				'not' in filter.field
			)
		) {
			return normalizeFilter(filter.field)
		}

		return {
			operator: filter.operator,
			field: filter.field,
			active: filter.active !== false
		}
	}

	// Field descriptor: { field: 'email', value: 'foo', operator?: '==' }
	if (typeof filter.field === 'string' && 'value' in filter) {
		return {
			operator: (filter.operator || EDataFilterOperator.Equal) as EDataFilterOperator,
			field: { [filter.field]: filter.value },
			active: filter.active !== false
		}
	}

	// Shorthand leaf: { email: 'alice@example.com' }
	const keys = Object.keys(filter).filter(k => k !== 'active')
	if (keys.length === 1) {
		return {
			operator: EDataFilterOperator.Equal,
			field: { [keys[0]]: filter[keys[0]] },
			active: filter.active !== false
		}
	}
	if (keys.length > 1) {
		return {
			operator: EDataFilterOperator.And,
			field: keys.map(k => ({
				operator: EDataFilterOperator.Equal,
				field: { [k]: filter[k] },
				active: true
			})),
			active: filter.active !== false
		}
	}

	return null
}

export const compileFilter = (
	filter: IDataFilter | any,
	options?: INormalizeOptions
): ((row: TDataRow) => boolean) => {
	if (!filter || filter.active === false) return () => true

	const norm = normalizeFilter(filter)
	if (!norm || norm.active === false) return () => true

	const compileNode = (node: IDataFilter): ((row: TDataRow) => boolean) => {
		if (!node || node.active === false) return () => true

		const op = node.operator
		if ((op as any) === 'not') {
			const childFn = compileNode(node.field as IDataFilter)
			return (row: TDataRow) => !childFn(row)
		}

		if (
			op === EDataFilterOperator.And ||
			op === EDataFilterOperator.Or ||
			op === EDataFilterOperator.Nand ||
			op === EDataFilterOperator.Nor
		) {
			const subFilters = Array.isArray(node.field) ? node.field : []
			const compiled = subFilters.map(compileNode)
			const count = compiled.length

			if (op === EDataFilterOperator.And) {
				if (count === 0) return () => true
				if (count === 1) return compiled[0]
				if (count === 2) {
					const f0 = compiled[0]
					const f1 = compiled[1]
					return (row: TDataRow) => f0(row) && f1(row)
				}
				return (row: TDataRow) => {
					for (let i = 0; i < count; i++) {
						if (!compiled[i](row)) return false
					}
					return true
				}
			}

			if (op === EDataFilterOperator.Or) {
				if (count === 0) return () => false
				if (count === 1) return compiled[0]
				if (count === 2) {
					const f0 = compiled[0]
					const f1 = compiled[1]
					return (row: TDataRow) => f0(row) || f1(row)
				}
				return (row: TDataRow) => {
					for (let i = 0; i < count; i++) {
						if (compiled[i](row)) return true
					}
					return false
				}
			}

			if (op === EDataFilterOperator.Nand) {
				if (count === 0) return () => false
				return (row: TDataRow) => {
					for (let i = 0; i < count; i++) {
						if (!compiled[i](row)) return true
					}
					return false
				}
			}

			// Nor
			if (count === 0) return () => true
			return (row: TDataRow) => {
				for (let i = 0; i < count; i++) {
					if (compiled[i](row)) return false
				}
				return true
			}
		}

		const field = node.field as Record<string, any>
		if (!field || typeof field !== 'object') return () => true

		const entries = Object.entries(field)
		if (entries.length === 0) return () => true

		const predicates: Array<(row: TDataRow) => boolean> = entries.map(([key, filterValue]) => {
			if (op === EDataFilterOperator.Equal || op === EDataFilterOperator.NotEqual) {
				const negate = op === EDataFilterOperator.NotEqual
				if (typeof filterValue === 'string') {
					const normFilter = normalizeFilterValue(filterValue, options)
					return (row: TDataRow) => {
						const rv = row
							? (row[key] !== undefined ? row[key] : (row.data && typeof row.data === 'object' ? row.data[key] : undefined))
							: undefined
						const match = typeof rv === 'string'
							? normalizeFilterValue(rv, options) === normFilter
							: compareEqual(rv, filterValue, options)
						return negate ? !match : match
					}
				}
				return (row: TDataRow) => {
					const rv = row
						? (row[key] !== undefined ? row[key] : (row.data && typeof row.data === 'object' ? row.data[key] : undefined))
						: undefined
					const match = compareEqual(rv, filterValue, options)
					return negate ? !match : match
				}
			} else if (op === EDataFilterOperator.Contains) {
				const negate = false
				if (filterValue === null || filterValue === undefined || filterValue === '') {
					return () => !negate
				}
				if (typeof filterValue === 'string') {
					const normFilter = normalizeFilterValue(filterValue, options)
					return (row: TDataRow) => {
						const rv = row
							? (row[key] !== undefined ? row[key] : (row.data && typeof row.data === 'object' ? row.data[key] : undefined))
							: undefined
						if (rv === null || rv === undefined) return negate
						if (typeof rv === 'string') {
							const match = normalizeFilterValue(rv, options).includes(normFilter)
							return negate ? !match : match
						}
						const match = compareContains(rv, filterValue, options)
						return negate ? !match : match
					}
				}
				return (row: TDataRow) => {
					const rv = row
						? (row[key] !== undefined ? row[key] : (row.data && typeof row.data === 'object' ? row.data[key] : undefined))
						: undefined
					if (rv === null || rv === undefined) return negate
					const match = compareContains(rv, filterValue, options)
					return negate ? !match : match
				}
			} else if (op === EDataFilterOperator.In || op === EDataFilterOperator.NotIn) {
				const negate = op === EDataFilterOperator.NotIn
				if (Array.isArray(filterValue) || filterValue instanceof Set) {
					const normStrings = new Set<string>()
					const rawValues = new Set<any>()
					for (const item of filterValue) {
						if (typeof item === 'string') {
							normStrings.add(normalizeFilterValue(item, options))
						} else {
							rawValues.add(item)
						}
					}
					return (row: TDataRow) => {
						const rv = row
							? (row[key] !== undefined ? row[key] : (row.data && typeof row.data === 'object' ? row.data[key] : undefined))
							: undefined
						if (typeof rv === 'string') {
							const match = normStrings.has(normalizeFilterValue(rv, options)) || (rawValues.size > 0 && compareIn(rv, filterValue, options))
							return negate ? !match : match
						}
						if (rv !== null && typeof rv !== 'object' && rawValues.has(rv)) {
							return !negate
						}
						const match = compareIn(rv, filterValue, options)
						return negate ? !match : match
					}
				}
			}

			return (row: TDataRow) => {
				const rv = row
					? (row[key] !== undefined ? row[key] : (row.data && typeof row.data === 'object' ? row.data[key] : undefined))
					: undefined
				return applyOperator(op, rv, filterValue, options)
			}
		})

		if (predicates.length === 1) return predicates[0]
		return (row: TDataRow) => {
			for (let i = 0; i < predicates.length; i++) {
				if (!predicates[i](row)) return false
			}
			return true
		}
	}

	return compileNode(norm)
}

export const evaluateFilter = (
	filter: IDataFilter | any,
	row: TDataRow,
	options?: INormalizeOptions
): boolean => {
	if (!filter || filter.active === false) return true

	const norm = normalizeFilter(filter)
	if (!norm || norm.active === false) return true

	const op = norm.operator
	if ((op as any) === 'not') {
		return !evaluateFilter(norm.field, row, options)
	}
	if (
		op === EDataFilterOperator.And ||
		op === EDataFilterOperator.Or ||
		op === EDataFilterOperator.Nand ||
		op === EDataFilterOperator.Nor
	) {
		return applyOperator(op, row, norm.field, options)
	}

	const field = norm.field as Record<string, any>
	if (!field || typeof field !== 'object') return true

	// Zero-allocation iteration: for...in loop directly inspects properties without creating keys arrays
	for (const key in field) {
		if (Object.prototype.hasOwnProperty.call(field, key)) {
			const filterValue = field[key]
			const rowValue = row
				? (row[key] !== undefined
					? row[key]
					: (row.data && typeof row.data === 'object' ? row.data[key] : undefined))
				: undefined
			if (!applyOperator(op, rowValue, filterValue, options)) {
				return false
			}
		}
	}
	return true
}

export const filterTreeData = (
	nodes: any[],
	filter: IDataFilter,
	options: {
		idKey: string
		parentKey: string
		normalizeOptions?: INormalizeOptions
	}
): { visibleNodes: any[]; expandedNodes: Set<string | number> } => {
	const { idKey, parentKey, normalizeOptions } = options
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

	const evaluator = compileFilter(filter, normalizeOptions)
	nodes.forEach(node => {
		const evalRow = node.data ? { ...node.data, ...node } : node
		if (evaluator(evalRow)) {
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
		normalizeOptions?: INormalizeOptions
	}
): { results: any[]; expandedNodes?: Set<string | number> } => {
	if (!filter || filter.active === false) {
		return { results: [...data] }
	}

	if (options?.treeOptions) {
		const { visibleNodes, expandedNodes } = filterTreeData(
			data,
			filter,
			{
				...options.treeOptions,
				normalizeOptions: options.normalizeOptions
			}
		)
		return { results: visibleNodes, expandedNodes }
	}

	const len = data.length
	const results: any[] = []

	// If no custom rowEvaluator is provided, detect if filter targets an encrypted field on raw envelopes
	if (!options?.rowEvaluator && len > 0) {
		const filterFields = extractFilterFieldNames(filter)
		for (const field of filterFields) {
			const hasEncryptedInSample = data.some(item => item !== undefined && item !== null && isEncryptedPayload(item?.[field]))
			if (hasEncryptedInSample) {
				console.warn(
					`[Katlux Providers] Filtering on encrypted field "${field}" without a searchIndex or decryptedCache is not supported. Encrypted records cannot be evaluated against plaintext filter values.`
				)
			}
		}
	}

	const evaluator = options?.rowEvaluator
		? options.rowEvaluator
		: compileFilter(filter, options?.normalizeOptions)

	for (let i = 0; i < len; i++) {
		const item = data[i]
		if (item === undefined || item === null) continue
		if (evaluator(item)) {
			results.push(item)
		}
	}
	return { results }
}

export const useFilterLogic = (defaultOptions?: INormalizeOptions) => {
	return {
		isEncryptedPayload,
		extractFilterFieldNames,
		normalizeFilter,
		normalizeFilterValue,
		foldAscii,
		compareEqual: (rowValue: any, filterValue: any, options?: INormalizeOptions) =>
			compareEqual(rowValue, filterValue, options ?? defaultOptions),
		compareIn: (rowValue: any, filterValue: any, options?: INormalizeOptions) =>
			compareIn(rowValue, filterValue, options ?? defaultOptions),
		compareContains: (rowValue: any, filterValue: any, options?: INormalizeOptions) =>
			compareContains(rowValue, filterValue, options ?? defaultOptions),
		compareValues: (rowValue: any, filterValue: any, options?: INormalizeOptions) =>
			compareValues(rowValue, filterValue, options ?? defaultOptions),
		applyOperator: (operator: string, rowValue: any, filterValue: any, options?: INormalizeOptions) =>
			applyOperator(operator, rowValue, filterValue, options ?? defaultOptions),
		evaluateFilter: (filter: IDataFilter | any, row: TDataRow, options?: INormalizeOptions) =>
			evaluateFilter(filter, row, options ?? defaultOptions),
		filterTreeData: (
			nodes: any[],
			filter: IDataFilter,
			options: { idKey: string; parentKey: string; normalizeOptions?: INormalizeOptions }
		) =>
			filterTreeData(nodes, filter, {
				...options,
				normalizeOptions: options.normalizeOptions ?? defaultOptions
			}),
		filterData: (
			data: any[],
			filter: IDataFilter,
			options?: {
				treeOptions?: { idKey: string; parentKey: string }
				rowEvaluator?: (row: any) => boolean
				normalizeOptions?: INormalizeOptions
			}
		) =>
			filterData(data, filter, {
				...options,
				normalizeOptions: options?.normalizeOptions ?? defaultOptions
			})
	}
}
