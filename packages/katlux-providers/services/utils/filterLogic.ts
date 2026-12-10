import type { TDataRow, IDataFilter, IEncryptedPayload } from '../types'
import { EDataFilterOperator, SEARCH_FILTER_NOT_OPERATOR } from '../types'
import { normalizeFilterValue, foldAscii, type INormalizeOptions } from './normalization'
import { parseNumericValue } from './numericParsing'

interface IFilterShape {
	operator?: string
	field?: unknown
	value?: unknown
	active?: boolean
	and?: unknown[]
	or?: unknown[]
	nand?: unknown[]
	nor?: unknown[]
	not?: unknown
	[key: string]: unknown
}

const isRecord = (val: unknown): val is Record<string, unknown> =>
	val !== null && typeof val === 'object'

const getRowField = (row: unknown, key: string): unknown => {
	if (!isRecord(row)) return undefined
	if (row[key] !== undefined) return row[key]
	if (isRecord(row.data)) return row.data[key]
	return undefined
}

/**
 * Detects whether an arbitrary value is an encrypted payload envelope.
 */
export const isEncryptedPayload = (payload: unknown): payload is IEncryptedPayload => {
	if (!isRecord(payload)) return false
	return payload.__encrypted === true
}

/**
 * Recursively extracts all target field names referenced by an active filter.
 */
export const extractFilterFieldNames = (filter: unknown): string[] => {
	if (!isRecord(filter)) return []
	const fields = new Set<string>()
	const walk = (f: unknown) => {
		if (!isRecord(f)) return
		const shape = f as IFilterShape
		if (Array.isArray(shape.and)) shape.and.forEach(walk)
		if (Array.isArray(shape.or)) shape.or.forEach(walk)
		if (Array.isArray(shape.nand)) shape.nand.forEach(walk)
		if (Array.isArray(shape.nor)) shape.nor.forEach(walk)
		if (isRecord(shape.not)) walk(shape.not)
		if (Array.isArray(shape.field)) {
			shape.field.forEach(walk)
		} else if (isRecord(shape.field)) {
			if (
				'operator' in shape.field ||
				'and' in shape.field ||
				'or' in shape.field ||
				'nand' in shape.field ||
				'nor' in shape.field ||
				'not' in shape.field
			) {
				walk(shape.field)
			} else {
				Object.keys(shape.field).forEach(k => fields.add(k))
			}
		} else if (typeof shape.field === 'string') {
			fields.add(shape.field)
		} else {
			Object.keys(shape).filter(k => k !== 'operator' && k !== 'active').forEach(k => fields.add(k))
		}
	}
	walk(filter)
	return Array.from(fields)
}

/**
 * Checks substring containment (`needle` in `haystack`) using shared normalization.
 */
export const compareContains = (rowValue: unknown, filterValue: unknown, options?: INormalizeOptions): boolean => {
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
export const compareIn = (rowValue: unknown, filterValue: unknown, options?: INormalizeOptions): boolean => {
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

export const compareEqual = (rowValue: unknown, filterValue: unknown, options?: INormalizeOptions): boolean => {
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

const toComparableNumber = (val: unknown): number | null => {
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

export const compareValues = (rowValue: unknown, filterValue: unknown, options?: INormalizeOptions): number => {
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

export const compareAnd = <TRow = TDataRow>(row: TRow, nested: unknown, options?: INormalizeOptions): boolean => {
	if (!nested) return true
	const subFilters: unknown[] = Array.isArray(nested)
		? nested
		: (isRecord(nested) ? Object.values(nested) : [])
	const len = subFilters.length
	for (let i = 0; i < len; i++) {
		const f = subFilters[i]
		if (isRecord(f)) {
			const active = f.active !== false
			if (active && !evaluateFilter(f, row, options)) {
				return false
			}
		}
	}
	return true
}

export const compareOr = <TRow = TDataRow>(row: TRow, nested: unknown, options?: INormalizeOptions): boolean => {
	if (!nested) return true
	const subFilters: unknown[] = Array.isArray(nested)
		? nested
		: (isRecord(nested) ? Object.values(nested) : [])
	const len = subFilters.length
	let hasActive = false
	for (let i = 0; i < len; i++) {
		const f = subFilters[i]
		if (isRecord(f)) {
			const active = f.active !== false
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
	rowValue: unknown,
	filterValue: unknown,
	options?: INormalizeOptions
): boolean => {
	switch (operator) {
		case EDataFilterOperator.And:
			return compareAnd(rowValue, filterValue, options)
		case EDataFilterOperator.Or:
			return compareOr(rowValue, filterValue, options)
		case EDataFilterOperator.Nand:
			return !compareAnd(rowValue, filterValue, options)
		case EDataFilterOperator.Nor:
			return !compareOr(rowValue, filterValue, options)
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
			if (isRecord(filterValue)) {
				const range = filterValue as { min?: unknown; from?: unknown; start?: unknown; max?: unknown; to?: unknown; end?: unknown }
				const min = range.min ?? range.from ?? range.start
				const max = range.max ?? range.to ?? range.end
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
export const normalizeFilter = (filter: unknown): IDataFilter | null => {
	if (!isRecord(filter)) return null
	const shape = filter as IFilterShape
	if (shape.active === false) return null

	// Compound shorthands: { and: [...] }, { or: [...] }, { nand: [...] }, { nor: [...] }
	if (Array.isArray(shape.and)) {
		return {
			operator: EDataFilterOperator.And,
			field: shape.and.map(normalizeFilter).filter((item): item is IDataFilter => item !== null),
			active: true
		}
	}
	if (Array.isArray(shape.or)) {
		return {
			operator: EDataFilterOperator.Or,
			field: shape.or.map(normalizeFilter).filter((item): item is IDataFilter => item !== null),
			active: true
		}
	}
	if (Array.isArray(shape.nand)) {
		return {
			operator: EDataFilterOperator.Nand,
			field: shape.nand.map(normalizeFilter).filter((item): item is IDataFilter => item !== null),
			active: true
		}
	}
	if (Array.isArray(shape.nor)) {
		return {
			operator: EDataFilterOperator.Nor,
			field: shape.nor.map(normalizeFilter).filter((item): item is IDataFilter => item !== null),
			active: true
		}
	}
	if (isRecord(shape.not)) {
		const normChild = normalizeFilter(shape.not)
		if (!normChild) return null
		return {
			operator: SEARCH_FILTER_NOT_OPERATOR as unknown as EDataFilterOperator,
			field: normChild,
			active: true
		}
	}

	// Filter with operator
	if (shape.operator) {
		const op = shape.operator
		if (typeof op === 'string' && op.toLowerCase().trim() === SEARCH_FILTER_NOT_OPERATOR) {
			const normChild = normalizeFilter(shape.field)
			if (!normChild) return null
			return {
				operator: SEARCH_FILTER_NOT_OPERATOR as unknown as EDataFilterOperator,
				field: normChild,
				active: true
			}
		}
		if (
			op === EDataFilterOperator.And ||
			op === EDataFilterOperator.Or ||
			op === EDataFilterOperator.Nand ||
			op === EDataFilterOperator.Nor
		) {
			const subFilters: unknown[] = Array.isArray(shape.field)
				? shape.field
				: (isRecord(shape.field) ? Object.values(shape.field) : [])
			return {
				operator: op as EDataFilterOperator,
				field: subFilters.map(normalizeFilter).filter((item): item is IDataFilter => item !== null),
				active: true
			}
		}

		if (
			isRecord(shape.field) &&
			(
				'operator' in shape.field ||
				EDataFilterOperator.And in shape.field ||
				EDataFilterOperator.Or in shape.field ||
				EDataFilterOperator.Nand in shape.field ||
				EDataFilterOperator.Nor in shape.field ||
				'not' in shape.field
			)
		) {
			return normalizeFilter(shape.field)
		}

		return {
			operator: shape.operator as EDataFilterOperator,
			field: shape.field as IDataFilter['field'],
			active: true
		}
	}

	// Field descriptor: { field: 'email', value: 'foo', operator?: '==' }
	if (typeof shape.field === 'string' && 'value' in shape) {
		return {
			operator: (shape.operator || EDataFilterOperator.Equal) as EDataFilterOperator,
			field: { [shape.field]: shape.value },
			active: true
		}
	}

	// Shorthand leaf: { email: 'alice@example.com' }
	const keys = Object.keys(shape).filter(k => k !== 'active')
	if (keys.length === 1) {
		return {
			operator: EDataFilterOperator.Equal,
			field: { [keys[0]]: shape[keys[0]] },
			active: true
		}
	}
	if (keys.length > 1) {
		return {
			operator: EDataFilterOperator.And,
			field: keys.map(k => ({
				operator: EDataFilterOperator.Equal,
				field: { [k]: shape[k] },
				active: true
			})),
			active: true
		}
	}

	return null
}

export const compileFilter = <TRow = TDataRow>(
	filter: unknown,
	options?: INormalizeOptions
): ((row: TRow) => boolean) => {
	if (!filter || (isRecord(filter) && filter.active === false)) return () => true

	const norm = normalizeFilter(filter)
	if (!norm || norm.active === false) return () => true

	const compileNode = (node: IDataFilter): ((row: TRow) => boolean) => {
		if (!node || node.active === false) return () => true

		const op = node.operator
		if ((op as string) === SEARCH_FILTER_NOT_OPERATOR) {
			const childFn = compileNode(node.field as IDataFilter)
			return (row: TRow) => !childFn(row)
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
					return (row: TRow) => f0(row) && f1(row)
				}
				return (row: TRow) => {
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
					return (row: TRow) => f0(row) || f1(row)
				}
				return (row: TRow) => {
					for (let i = 0; i < count; i++) {
						if (compiled[i](row)) return true
					}
					return false
				}
			}

			if (op === EDataFilterOperator.Nand) {
				if (count === 0) return () => false
				return (row: TRow) => {
					for (let i = 0; i < count; i++) {
						if (!compiled[i](row)) return true
					}
					return false
				}
			}

			// Nor
			if (count === 0) return () => true
			return (row: TRow) => {
				for (let i = 0; i < count; i++) {
					if (compiled[i](row)) return false
				}
				return true
			}
		}

		const field = node.field as Record<string, unknown>
		if (!isRecord(field)) return () => true

		const entries = Object.entries(field)
		if (entries.length === 0) return () => true

		const predicates: Array<(row: TRow) => boolean> = entries.map(([key, filterValue]) => {
			if (op === EDataFilterOperator.Equal || op === EDataFilterOperator.NotEqual) {
				const negate = op === EDataFilterOperator.NotEqual
				if (typeof filterValue === 'string') {
					const normFilter = normalizeFilterValue(filterValue, options)
					return (row: TRow) => {
						const rv = getRowField(row, key)
						const match = typeof rv === 'string'
							? normalizeFilterValue(rv, options) === normFilter
							: compareEqual(rv, filterValue, options)
						return negate ? !match : match
					}
				}
				return (row: TRow) => {
					const rv = getRowField(row, key)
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
					return (row: TRow) => {
						const rv = getRowField(row, key)
						if (rv === null || rv === undefined) return negate
						if (typeof rv === 'string') {
							const match = normalizeFilterValue(rv, options).includes(normFilter)
							return negate ? !match : match
						}
						const match = compareContains(rv, filterValue, options)
						return negate ? !match : match
					}
				}
				return (row: TRow) => {
					const rv = getRowField(row, key)
					if (rv === null || rv === undefined) return negate
					const match = compareContains(rv, filterValue, options)
					return negate ? !match : match
				}
			} else if (op === EDataFilterOperator.In || op === EDataFilterOperator.NotIn) {
				const negate = op === EDataFilterOperator.NotIn
				if (Array.isArray(filterValue) || filterValue instanceof Set) {
					const normStrings = new Set<string>()
					const rawValues = new Set<unknown>()
					for (const item of filterValue) {
						if (typeof item === 'string') {
							normStrings.add(normalizeFilterValue(item, options))
						} else {
							rawValues.add(item)
						}
					}
					return (row: TRow) => {
						const rv = getRowField(row, key)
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

			return (row: TRow) => {
				const rv = getRowField(row, key)
				return applyOperator(op, rv, filterValue, options)
			}
		})

		if (predicates.length === 1) return predicates[0]
		return (row: TRow) => {
			for (let i = 0; i < predicates.length; i++) {
				if (!predicates[i](row)) return false
			}
			return true
		}
	}

	return compileNode(norm)
}

export const evaluateFilter = <TRow = TDataRow>(
	filter: unknown,
	row: TRow,
	options?: INormalizeOptions
): boolean => {
	if (!filter || (isRecord(filter) && filter.active === false)) return true

	const norm = normalizeFilter(filter)
	if (!norm || norm.active === false) return true

	const op = norm.operator
	if ((op as string) === SEARCH_FILTER_NOT_OPERATOR) {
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

	const field = norm.field as Record<string, unknown>
	if (!isRecord(field)) return true

	// Zero-allocation iteration: for...in loop directly inspects properties without creating keys arrays
	for (const key in field) {
		if (Object.prototype.hasOwnProperty.call(field, key)) {
			const filterValue = field[key]
			const rowValue = getRowField(row, key)
			if (!applyOperator(op, rowValue, filterValue, options)) {
				return false
			}
		}
	}
	return true
}

export const filterTreeData = <TRow = TDataRow>(
	nodes: TRow[],
	filter: IDataFilter,
	options: {
		idKey: string
		parentKey: string
		normalizeOptions?: INormalizeOptions
	}
): { visibleNodes: TRow[]; expandedNodes: Set<string | number> } => {
	const { idKey, parentKey, normalizeOptions } = options
	const getNodeId = (n: TRow): string | number => (n as Record<string, unknown>)[idKey] as string | number
	const getParentId = (n: TRow): string | number | null | undefined =>
		(n as Record<string, unknown>)[parentKey] as string | number | null | undefined

	const nodeMap = new Map<string | number, TRow>(nodes.map(node => [getNodeId(node), node]))

	const childrenMap = new Map<string | number, TRow[]>()
	nodes.forEach(node => {
		const pId = getParentId(node)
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

	const evaluator = compileFilter<TRow>(filter, normalizeOptions)
	nodes.forEach(node => {
		const evalRow = isRecord(node) && isRecord(node.data) ? { ...node.data, ...node } : node
		if (evaluator(evalRow as TRow)) {
			matchingNodeIds.add(getNodeId(node))
		}
	})

	const addDescendants = (nodeId: string | number) => {
		const children = childrenMap.get(nodeId)
		if (children && children.length > 0) {
			expandedNodes.add(nodeId)
			children.forEach(child => {
				const childId = getNodeId(child)
				visibleNodeIds.add(childId)
				addDescendants(childId)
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
				const pId = getParentId(node)
				if (pId != null) {
					expandedNodes.add(pId)
					currentId = pId
				} else {
					currentId = null
				}
			} else {
				break
			}
		}
	})

	const visibleNodes = nodes.filter(node => visibleNodeIds.has(getNodeId(node)))
	return { visibleNodes, expandedNodes }
}

export const filterData = <TRow = TDataRow>(
	data: TRow[],
	filter: IDataFilter,
	options?: {
		treeOptions?: {
			idKey: string
			parentKey: string
		}
		rowEvaluator?: (row: TRow) => boolean
		normalizeOptions?: INormalizeOptions
	}
): { results: TRow[]; expandedNodes?: Set<string | number> } => {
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
	const results: TRow[] = []

	// If no custom rowEvaluator is provided, detect if filter targets an encrypted field on raw envelopes
	if (!options?.rowEvaluator && len > 0) {
		const filterFields = extractFilterFieldNames(filter)
		for (const field of filterFields) {
			const hasEncryptedInSample = data.some(
				item => item !== undefined && item !== null && isEncryptedPayload(isRecord(item) ? item[field] : undefined)
			)
			if (hasEncryptedInSample) {
				console.warn(
					`[Katlux Providers] Filtering on encrypted field "${field}" without a searchIndex or decryptedCache is not supported. Encrypted records cannot be evaluated against plaintext filter values.`
				)
			}
		}
	}

	const evaluator = options?.rowEvaluator
		? options.rowEvaluator
		: compileFilter<TRow>(filter, options?.normalizeOptions)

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
		compareEqual: (rowValue: unknown, filterValue: unknown, options?: INormalizeOptions) =>
			compareEqual(rowValue, filterValue, options ?? defaultOptions),
		compareIn: (rowValue: unknown, filterValue: unknown, options?: INormalizeOptions) =>
			compareIn(rowValue, filterValue, options ?? defaultOptions),
		compareContains: (rowValue: unknown, filterValue: unknown, options?: INormalizeOptions) =>
			compareContains(rowValue, filterValue, options ?? defaultOptions),
		compareValues: (rowValue: unknown, filterValue: unknown, options?: INormalizeOptions) =>
			compareValues(rowValue, filterValue, options ?? defaultOptions),
		applyOperator: (operator: string, rowValue: unknown, filterValue: unknown, options?: INormalizeOptions) =>
			applyOperator(operator, rowValue, filterValue, options ?? defaultOptions),
		evaluateFilter: <TRow = TDataRow>(filter: unknown, row: TRow, options?: INormalizeOptions) =>
			evaluateFilter(filter, row, options ?? defaultOptions),
		filterTreeData: <TRow = TDataRow>(
			nodes: TRow[],
			filter: IDataFilter,
			options: { idKey: string; parentKey: string; normalizeOptions?: INormalizeOptions }
		) =>
			filterTreeData(nodes, filter, {
				...options,
				normalizeOptions: options.normalizeOptions ?? defaultOptions
			}),
		filterData: <TRow = TDataRow>(
			data: TRow[],
			filter: IDataFilter,
			options?: {
				treeOptions?: { idKey: string; parentKey: string }
				rowEvaluator?: (row: TRow) => boolean
				normalizeOptions?: INormalizeOptions
			}
		) =>
			filterData(data, filter, {
				...options,
				normalizeOptions: options?.normalizeOptions ?? defaultOptions
			})
	}
}
