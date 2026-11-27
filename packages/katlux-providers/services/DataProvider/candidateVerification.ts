import { EDataFilterOperator, SEARCH_FILTER_NOT_OPERATOR, type IDataFilter, type IProviderEncryptionOptions } from '../types'
import { evaluateFilter, filterTreeData, normalizeFilter } from '../utils/filterLogic'
import { normalizeFilterValue, type INormalizeOptions } from '../utils/normalization'
import { collectEncryptedFieldNames } from './outboundFilter'

/** Default minimum query length before trigram indexing applies without post-verification. */
const DEFAULT_MIN_SEARCH_LENGTH = 3

/** Safety bound on sequential server candidate refill pages per fill call. */
export const MAX_CANDIDATE_REFILL_PAGES = 100

function canonicalizeOperator(op: unknown): unknown {
	if (typeof op !== 'string') return op
	switch (op.toLowerCase().trim()) {
		case '===':
		case 'eq':
		case EDataFilterOperator.Equal:
			return EDataFilterOperator.Equal
		case '!==':
		case 'ne':
		case EDataFilterOperator.NotEqual:
			return EDataFilterOperator.NotEqual
		case 'gt':
		case EDataFilterOperator.GreaterThan:
			return EDataFilterOperator.GreaterThan
		case 'gte':
		case EDataFilterOperator.GreaterThanOrEqual:
			return EDataFilterOperator.GreaterThanOrEqual
		case 'lt':
		case EDataFilterOperator.LessThan:
			return EDataFilterOperator.LessThan
		case 'lte':
		case EDataFilterOperator.LessThanOrEqual:
			return EDataFilterOperator.LessThanOrEqual
		case 'between':
		case EDataFilterOperator.Between:
			return EDataFilterOperator.Between
		case 'in':
		case EDataFilterOperator.In:
			return EDataFilterOperator.In
		case 'nin':
		case 'notin':
		case EDataFilterOperator.NotIn:
			return EDataFilterOperator.NotIn
		case 'contains':
		case EDataFilterOperator.Contains:
			return EDataFilterOperator.Contains
		case 'like':
		case EDataFilterOperator.Like:
			return EDataFilterOperator.Like
		case 'and':
		case EDataFilterOperator.And:
			return EDataFilterOperator.And
		case 'or':
		case EDataFilterOperator.Or:
			return EDataFilterOperator.Or
		case 'nand':
		case EDataFilterOperator.Nand:
			return EDataFilterOperator.Nand
		case 'nor':
		case EDataFilterOperator.Nor:
			return EDataFilterOperator.Nor
		case SEARCH_FILTER_NOT_OPERATOR:
			return SEARCH_FILTER_NOT_OPERATOR
		default:
			return op
	}
}

function isCompoundOp(op: unknown): boolean {
	return (
		op === EDataFilterOperator.And ||
		op === EDataFilterOperator.Or ||
		op === EDataFilterOperator.Nand ||
		op === EDataFilterOperator.Nor
	)
}

function isRangeOperator(op: unknown): boolean {
	return (
		op === EDataFilterOperator.GreaterThan ||
		op === EDataFilterOperator.GreaterThanOrEqual ||
		op === EDataFilterOperator.LessThan ||
		op === EDataFilterOperator.LessThanOrEqual ||
		op === EDataFilterOperator.Between
	)
}

/**
 * Extracts normalization options (`locale`, `asciiFold`, `normalizer`) configured on provider encryption options.
 */
export function extractEncryptionNormalizeOptions(
	encryption?: IProviderEncryptionOptions
): INormalizeOptions | undefined {
	if (!encryption) return undefined
	const enc = encryption as IProviderEncryptionOptions & Record<string, any>
	if (enc.locale === undefined && enc.asciiFold === undefined && enc.normalizer === undefined) {
		return undefined
	}
	return {
		locale: enc.locale,
		asciiFold: enc.asciiFold,
		normalizer: enc.normalizer
	}
}

/**
 * Normalizes Katlux filter ASTs including direct field descriptors
 * (`{ field: 'name', operator: 'contains', value: 'foo' }`), compound shorthands, and standard filters.
 */
export function normalizeServerFilter(filter: any): IDataFilter | null {
	if (!filter || typeof filter !== 'object') return null
	if (filter.active === false) return null

	const preprocess = (node: any): any => {
		if (!node || typeof node !== 'object') return node
		if (Array.isArray(node)) return node.map(preprocess)

		if (typeof node.field === 'string') {
			const val = node.value !== undefined ? node.value : (node.val !== undefined ? node.val : node.target)
			if (val !== undefined) {
				return {
					operator: canonicalizeOperator(node.operator ?? EDataFilterOperator.Equal),
					field: { [node.field]: val },
					active: node.active !== false
				}
			}
		}

		const canonicalOp = node.operator !== undefined ? canonicalizeOperator(node.operator) : undefined

		for (const key of ['and', 'or', 'nand', 'nor'] as const) {
			if (Array.isArray(node[key])) {
				return {
					...node,
					[key]: node[key].map(preprocess)
				}
			}
		}

		if (node.not && typeof node.not === 'object') {
			return {
				...node,
				not: preprocess(node.not)
			}
		}

		if (isCompoundOp(canonicalOp) && node.field) {
			if (Array.isArray(node.field)) {
				return {
					...node,
					operator: canonicalOp,
					field: node.field.map(preprocess)
				}
			}
			if (typeof node.field === 'object') {
				const mapped: Record<string, any> = {}
				for (const [k, v] of Object.entries(node.field)) {
					mapped[k] = v && typeof v === 'object' ? preprocess(v) : v
				}
				return {
					...node,
					operator: canonicalOp,
					field: mapped
				}
			}
		}

		if (
			node.field &&
			typeof node.field === 'object' &&
			('operator' in node.field || 'and' in node.field || 'or' in node.field || 'nand' in node.field || 'nor' in node.field || 'not' in node.field)
		) {
			return {
				...node,
				...(canonicalOp !== undefined ? { operator: canonicalOp } : {}),
				field: preprocess(node.field)
			}
		}

		if (canonicalOp !== undefined && canonicalOp !== node.operator) {
			return {
				...node,
				operator: canonicalOp
			}
		}

		return node
	}

	return normalizeFilter(preprocess(filter))
}

/**
 * Determines whether an active server filter can yield candidate false positives
 * (trigram substring queries, scalar `in`/`notIn`, range-bucket queries, or short queries)
 * and therefore requires client-side post-decryption verification.
 */
export function shouldPostVerifyServerFilter(
	filter: IDataFilter | null | undefined,
	encryption?: IProviderEncryptionOptions
): boolean {
	if (!encryption?.enabled || !filter || filter.active === false) return false
	const norm = normalizeServerFilter(filter)
	if (!norm || norm.active === false) return false

	const enc = encryption as IProviderEncryptionOptions & Record<string, any>
	const normOpts = extractEncryptionNormalizeOptions(encryption)
	const minSearchLength = typeof enc.minSearchLength === 'number' ? enc.minSearchLength : DEFAULT_MIN_SEARCH_LENGTH
	const encryptedFields = collectEncryptedFieldNames(encryption)
	const rangeBuckets = enc.rangeBuckets || enc.shadowBuckets || enc.rangeBucketFields

	const inspectNode = (node: IDataFilter | null): boolean => {
		if (!node || node.active === false) return false
		const op = canonicalizeOperator(node.operator)

		if (op === SEARCH_FILTER_NOT_OPERATOR) {
			return inspectNode(normalizeServerFilter(node.field))
		}

		if (isCompoundOp(op)) {
			const subFilters: IDataFilter[] = Array.isArray(node.field)
				? (node.field as IDataFilter[])
				: (node.field && typeof node.field === 'object' ? Object.values(node.field as Record<string, any>) : [])
			return subFilters.some(sf => inspectNode(normalizeServerFilter(sf)))
		}

		const fieldObj = node.field
		if (!fieldObj || typeof fieldObj !== 'object' || Array.isArray(fieldObj)) {
			return false
		}

		for (const [key, filterValue] of Object.entries(fieldObj)) {
			const isTargetEncrypted = encryptedFields.size > 0 ? encryptedFields.has(key) : true
			if (!isTargetEncrypted) continue

			const bucketConfig = rangeBuckets?.[key]
			const isRange = isRangeOperator(op)
			if (
				bucketConfig &&
				(
					isRange ||
					op === EDataFilterOperator.Equal ||
					op === EDataFilterOperator.NotEqual ||
					op === EDataFilterOperator.In ||
					op === EDataFilterOperator.NotIn
				)
			) {
				return true
			}
			if (isRange) {
				return true
			}
			if (op === EDataFilterOperator.Contains || op === EDataFilterOperator.Like) {
				return true
			}
			if (
				(op === EDataFilterOperator.In || op === EDataFilterOperator.NotIn) &&
				!(Array.isArray(filterValue) || filterValue instanceof Set)
			) {
				return true
			}
			if (typeof filterValue === 'string') {
				const normalizedTerm = normalizeFilterValue(filterValue, normOpts)
				if (normalizedTerm.length < minSearchLength) {
					return true
				}
			}
		}

		return false
	}

	return inspectNode(norm)
}

/**
 * Logs debug telemetry when client post-decryption verification discards false-positive server candidates.
 */
export function logCandidatePruningTelemetry(
	contextLabel: string,
	discardedCount: number,
	candidateCount: number
): void {
	if (discardedCount <= 0) return
	console.debug(
		`[Katlux Providers] Post-decryption verification (${contextLabel}) pruned ${discardedCount} false-positive candidate(s) out of ${candidateCount} server row(s).`
	)
}

/**
 * Evaluates decrypted server candidate rows against the original plaintext filter
 * to eliminate blind-index / trigram / range-bucket false positives.
 */
export function verifyServerCandidateRows<T = any>(
	rows: T[],
	filter: IDataFilter | null | undefined,
	encryption?: IProviderEncryptionOptions,
	options?: {
		treeOptions?: { idKey: string; parentKey: string }
		contextLabel?: string
		logTelemetry?: boolean
	}
): { verifiedRows: T[]; discardedCount: number } {
	if (!Array.isArray(rows) || rows.length === 0 || !filter || filter.active === false) {
		return { verifiedRows: rows, discardedCount: 0 }
	}
	const normFilter = normalizeServerFilter(filter)
	if (!normFilter || normFilter.active === false) {
		return { verifiedRows: rows, discardedCount: 0 }
	}

	const normalizeOptions = extractEncryptionNormalizeOptions(encryption)
	let verifiedRows: T[]

	if (options?.treeOptions) {
		const { idKey, parentKey } = options.treeOptions
		const allHaveId = rows.every(
			r => r && typeof r === 'object' && (r as any)[idKey] !== undefined && (r as any)[idKey] !== null
		)
		if (allHaveId) {
			const { visibleNodes } = filterTreeData(rows, normFilter, {
				idKey,
				parentKey,
				normalizeOptions
			})
			verifiedRows = visibleNodes as T[]
		} else {
			verifiedRows = rows.filter(row => {
				const evalTarget = (row && typeof row === 'object' && (row as any).data && typeof (row as any).data === 'object')
					? { ...(row as any).data, ...row }
					: row
				return evaluateFilter(normFilter, evalTarget as any, normalizeOptions)
			})
		}
	} else {
		verifiedRows = rows.filter(row => {
			const evalTarget = (row && typeof row === 'object' && (row as any).data && typeof (row as any).data === 'object')
				? { ...(row as any).data, ...row }
				: row
			return evaluateFilter(normFilter, evalTarget as any, normalizeOptions)
		})
	}

	const discardedCount = Math.max(0, rows.length - verifiedRows.length)
	if (discardedCount > 0 && options?.logTelemetry !== false) {
		logCandidatePruningTelemetry(options?.contextLabel || 'ServerDataProvider', discardedCount, rows.length)
	}

	return { verifiedRows, discardedCount }
}

/**
 * Slices verified tree nodes by root index range `[startRootIdx, endRootIdx)` when `paginateBy === 'root'`.
 */
export function getTreeRootsAndSlice<T = any>(
	visibleNodes: T[],
	idKey: string,
	parentKey: string,
	startRootIdx: number,
	endRootIdx: number
): { rows: T[]; rootCount: number } {
	if (!Array.isArray(visibleNodes) || visibleNodes.length === 0) {
		return { rows: [], rootCount: 0 }
	}

	const nodeMap = new Map<unknown, T>()
	for (const node of visibleNodes) {
		if (node && typeof node === 'object') {
			const id = (node as any)[idKey]
			if (id !== undefined && id !== null) {
				nodeMap.set(id, node)
			}
		}
	}

	const roots: T[] = []
	for (const node of visibleNodes) {
		if (!node || typeof node !== 'object') continue
		const pId = (node as any)[parentKey]
		if (pId === null || pId === undefined || !nodeMap.has(pId)) {
			roots.push(node)
		}
	}

	const targetRoots = roots.slice(startRootIdx, endRootIdx)
	const targetRootIds = new Set<unknown>(targetRoots.map(r => (r as any)[idKey]))

	const getRootId = (node: T): unknown => {
		let curr: any = node
		const visited = new Set<unknown>()
		while (curr && curr[parentKey] !== null && curr[parentKey] !== undefined) {
			const pId = curr[parentKey]
			if (visited.has(pId)) break
			visited.add(pId)
			const parent = nodeMap.get(pId)
			if (!parent) break
			curr = parent
		}
		return curr ? curr[idKey] : undefined
	}

	const rows = visibleNodes.filter(n => targetRootIds.has(getRootId(n)))
	return { rows, rootCount: roots.length }
}

