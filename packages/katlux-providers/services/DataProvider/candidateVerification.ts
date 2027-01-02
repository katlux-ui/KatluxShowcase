import { EDataFilterOperator, SEARCH_FILTER_NOT_OPERATOR, type IDataFilter, type IProviderEncryptionOptions, type TDataRow } from '../types'
import type { IEncryptedFilterRewriteOptions } from '../EncryptionProvider/types'
import { evaluateFilter, filterTreeData, normalizeFilter } from '../utils/filterLogic'
import { normalizeFilterValue, type INormalizeOptions } from '../utils/normalization'
import { resolveEffectiveMinSearchLength } from '../EncryptionProvider/searchIndex/searchIndexTypes'
import { collectEncryptedFieldNames } from './outboundFilter'

/**
 * Default bounded maximum of server candidate-verification page fetches
 * performed per page load or range fill to prevent excessive round-trips.
 */
export const DEFAULT_MAX_CANDIDATE_REFILL_PAGES = 3

/**
 * Hard upper safety cap for per-page candidate-verification refill requests when configured explicitly.
 */
export const MAX_CANDIDATE_REFILL_PAGES_HARD_CAP = 20

/**
 * Default bounded number of concurrent server candidate-verification refill requests
 * issued per prefetch wave once `serverRowCount` is known.
 */
export const DEFAULT_CANDIDATE_REFILL_CONCURRENCY = 2

/**
 * Hard upper safety cap for concurrent candidate-verification refill requests per wave.
 */
export const MAX_CANDIDATE_REFILL_CONCURRENCY_HARD_CAP = 10

/**
 * Safety bound for full unpaginated `fetchAll()` scans over server candidate streams.
 */
export const MAX_FETCH_ALL_CANDIDATE_PAGES = 100

/**
 * Default bounded cap on server candidate refill pages per fill call.
 */
export const MAX_CANDIDATE_REFILL_PAGES = DEFAULT_MAX_CANDIDATE_REFILL_PAGES

/**
 * Normalizes a caller-supplied `maxCandidateRefillPages` option into the bounded `[1, MAX_CANDIDATE_REFILL_PAGES_HARD_CAP]` range.
 */
export function resolveMaxCandidateRefillPages(value?: number): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		return DEFAULT_MAX_CANDIDATE_REFILL_PAGES
	}
	return Math.min(MAX_CANDIDATE_REFILL_PAGES_HARD_CAP, Math.max(1, Math.floor(value)))
}

/**
 * Normalizes a caller-supplied `candidateRefillConcurrency` option into the bounded `[1, MAX_CANDIDATE_REFILL_CONCURRENCY_HARD_CAP]` range.
 */
export function resolveCandidateRefillConcurrency(value?: number): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		return DEFAULT_CANDIDATE_REFILL_CONCURRENCY
	}
	return Math.min(MAX_CANDIDATE_REFILL_CONCURRENCY_HARD_CAP, Math.max(1, Math.floor(value)))
}

/**
 * Computes how many consecutive offset-based refill pages to fetch in the next wave.
 * Before `serverRowCount` is known (cold start), returns `1` so small or high-selectivity
 * queries never trigger speculative extra requests.
 */
export function computeCandidateRefillWaveSize(params: {
	concurrency: number
	remainingBudget: number
	serverRowCount: number | null
	fetchedServerRows: number
	fetchSize: number
}): number {
	const { concurrency, remainingBudget, serverRowCount, fetchedServerRows, fetchSize } = params
	if (remainingBudget <= 1 || concurrency <= 1) return 1
	if (serverRowCount === null || serverRowCount <= 0 || fetchSize <= 0) return 1
	const remainingRows = Math.max(0, serverRowCount - fetchedServerRows)
	const remainingServerPages = Math.ceil(remainingRows / fetchSize)
	return Math.max(1, Math.min(concurrency, remainingBudget, remainingServerPages))
}

/**
 * Launches a bounded wave of consecutive offset-based candidate refill page requests concurrently.
 * Each entry settles without triggering unhandled rejections, and `abortRemaining()` cancels
 * unsettled sibling requests when the target count is reached, the stream exhausts, or an earlier
 * page fails/aborts.
 */
export function launchCandidateRefillWave<TResult>(
	startPage: number,
	waveSize: number,
	fetchPage: (serverPage: number, signal: AbortSignal) => TResult | Promise<TResult>,
	outerSignal?: AbortSignal
) {
	const waveController = new AbortController()
	const onOuterAbort = () => waveController.abort()
	if (outerSignal) {
		if (outerSignal.aborted) {
			waveController.abort()
		} else {
			outerSignal.addEventListener('abort', onOuterAbort, { once: true })
		}
	}

	const entries: Array<{
		serverPage: number
		promise: Promise<PromiseSettledResult<TResult>>
		getSettled: () => PromiseSettledResult<TResult> | null
	}> = []

	for (let i = 0; i < waveSize; i++) {
		if (waveController.signal.aborted) break
		const serverPage = startPage + i
		let settled: PromiseSettledResult<TResult> | null = null
		const record = (outcome: PromiseSettledResult<TResult>): PromiseSettledResult<TResult> => {
			settled = outcome
			return outcome
		}
		let rawPromise: Promise<TResult>
		try {
			rawPromise = Promise.resolve(fetchPage(serverPage, waveController.signal))
		} catch (reason) {
			rawPromise = Promise.reject(reason)
		}
		const promise = rawPromise.then(
			(value) => record({ status: 'fulfilled', value }),
			(reason) => record({ status: 'rejected', reason })
		)
		entries.push({
			serverPage,
			promise,
			getSettled: () => settled
		})
	}

	const abortRemaining = () => {
		if (entries.some((entry) => entry.getSettled() === null)) {
			waveController.abort()
		}
	}

	const cleanup = () => {
		if (outerSignal) {
			outerSignal.removeEventListener('abort', onOuterAbort)
		}
	}

	return { entries, abortRemaining, cleanup }
}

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
	if (encryption.locale === undefined && encryption.asciiFold === undefined && encryption.normalizer === undefined) {
		return undefined
	}
	return {
		locale: encryption.locale,
		asciiFold: encryption.asciiFold,
		normalizer: encryption.normalizer
	}
}

/**
 * Normalizes Katlux filter ASTs including direct field descriptors
 * (`{ field: 'name', operator: 'contains', value: 'foo' }`), compound shorthands, and standard filters.
 */
export function normalizeServerFilter(filter: unknown): IDataFilter | null {
	if (!filter || typeof filter !== 'object') return null
	if ((filter as { active?: unknown }).active === false) return null

	const preprocess = (node: unknown): unknown => {
		if (!node || typeof node !== 'object') return node
		if (Array.isArray(node)) return node.map(preprocess)

		const rec = node as Record<string, unknown>

		if (typeof rec.field === 'string') {
			const val = rec.value !== undefined ? rec.value : (rec.val !== undefined ? rec.val : rec.target)
			if (val !== undefined) {
				return {
					operator: canonicalizeOperator(rec.operator ?? EDataFilterOperator.Equal),
					field: { [rec.field]: val },
					active: rec.active !== false
				}
			}
		}

		const canonicalOp = rec.operator !== undefined ? canonicalizeOperator(rec.operator) : undefined

		for (const key of ['and', 'or', 'nand', 'nor'] as const) {
			if (Array.isArray(rec[key])) {
				return {
					...rec,
					[key]: (rec[key] as unknown[]).map(preprocess)
				}
			}
		}

		if (rec.not && typeof rec.not === 'object') {
			return {
				...rec,
				not: preprocess(rec.not)
			}
		}

		if (isCompoundOp(canonicalOp) && rec.field) {
			if (Array.isArray(rec.field)) {
				return {
					...rec,
					operator: canonicalOp,
					field: rec.field.map(preprocess)
				}
			}
			if (typeof rec.field === 'object') {
				const mapped: Record<string, unknown> = {}
				for (const [k, v] of Object.entries(rec.field as Record<string, unknown>)) {
					mapped[k] = v && typeof v === 'object' ? preprocess(v) : v
				}
				return {
					...rec,
					operator: canonicalOp,
					field: mapped
				}
			}
		}

		if (
			rec.field &&
			typeof rec.field === 'object' &&
			('operator' in rec.field || 'and' in rec.field || 'or' in rec.field || 'nand' in rec.field || 'nor' in rec.field || 'not' in rec.field)
		) {
			return {
				...rec,
				...(canonicalOp !== undefined ? { operator: canonicalOp } : {}),
				field: preprocess(rec.field)
			}
		}

		if (canonicalOp !== undefined && canonicalOp !== rec.operator) {
			return {
				...rec,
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

	const enc = encryption as IProviderEncryptionOptions &
		Partial<Pick<IEncryptedFilterRewriteOptions, 'rangeBucketFields'>>
	const normOpts = extractEncryptionNormalizeOptions(encryption)
	const minSearchLength = resolveEffectiveMinSearchLength(enc.minSearchLength)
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
				: (node.field && typeof node.field === 'object' ? Object.values(node.field as Record<string, IDataFilter>) : [])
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
			if (filterValue === null || filterValue === undefined) {
				return true
			}
			if (Array.isArray(filterValue) || filterValue instanceof Set) {
				const items = Array.isArray(filterValue) ? filterValue : Array.from(filterValue)
				if (items.some(v => v === null || v === undefined)) {
					return true
				}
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
export function verifyServerCandidateRows<T = TDataRow>(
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

	const evaluateRow = (row: T): boolean => {
		const rowRec = row && typeof row === 'object' ? (row as Record<string, unknown>) : null
		const evalTarget = rowRec && rowRec.data && typeof rowRec.data === 'object'
			? { ...(rowRec.data as Record<string, unknown>), ...rowRec }
			: row
		return evaluateFilter(normFilter, evalTarget as TDataRow, normalizeOptions)
	}

	if (options?.treeOptions) {
		const { idKey, parentKey } = options.treeOptions
		const allHaveId = rows.every(
			r => r && typeof r === 'object' && (r as Record<string, unknown>)[idKey] !== undefined && (r as Record<string, unknown>)[idKey] !== null
		)
		if (allHaveId) {
			const { visibleNodes } = filterTreeData(rows, normFilter, {
				idKey,
				parentKey,
				normalizeOptions
			})
			verifiedRows = visibleNodes as T[]
		} else {
			verifiedRows = rows.filter(evaluateRow)
		}
	} else {
		verifiedRows = rows.filter(evaluateRow)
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
export function getTreeRootsAndSlice<T = TDataRow>(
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
			const id = (node as Record<string, unknown>)[idKey]
			if (id !== undefined && id !== null) {
				nodeMap.set(id, node)
			}
		}
	}

	const roots: T[] = []
	for (const node of visibleNodes) {
		if (!node || typeof node !== 'object') continue
		const pId = (node as Record<string, unknown>)[parentKey]
		if (pId === null || pId === undefined || !nodeMap.has(pId)) {
			roots.push(node)
		}
	}

	const targetRoots = roots.slice(startRootIdx, endRootIdx)
	const targetRootIds = new Set<unknown>(targetRoots.map(r => (r as Record<string, unknown>)[idKey]))

	const getRootId = (node: T): unknown => {
		let curr: Record<string, unknown> | undefined = node as Record<string, unknown>
		const visited = new Set<unknown>()
		while (curr && curr[parentKey] !== null && curr[parentKey] !== undefined) {
			const pId = curr[parentKey]
			if (visited.has(pId)) break
			visited.add(pId)
			const parent = nodeMap.get(pId)
			if (!parent) break
			curr = parent as Record<string, unknown>
		}
		return curr ? curr[idKey] : undefined
	}

	const rows = visibleNodes.filter(n => targetRootIds.has(getRootId(n)))
	return { rows, rootCount: roots.length }
}

