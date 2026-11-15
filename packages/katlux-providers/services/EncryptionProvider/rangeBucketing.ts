import { EDataFilterOperator } from '../types'
import type {
	TRangeBucketConfig,
	TDateBucketGranularity,
	IDateRangeBucketConfig,
	ISteppedRangeBucketConfig,
	ITierRangeBucketConfig
} from '../types/encryption/search'

/**
 * Default minimum numeric bucket width enforced to prevent micro-bucketing
 * (which approaches 1:1 deterministic equality leakage / exact value recovery).
 */
export const DEFAULT_MIN_BUCKET_STEP = 100

/**
 * High-sensitivity personal and demographic fields where deterministic shadow-bucket
 * range indexes carry elevated distribution-profiling and inference risk.
 */
export const SENSITIVE_RANGE_BUCKET_FIELDS: readonly string[] = [
	'salary',
	'income',
	'compensation',
	'netWorth',
	'creditScore',
	'ssn',
	'age',
	'birthDate',
	'dateOfBirth',
	'dob'
]

const SENSITIVE_FINANCIAL_FIELDS = new Set(['salary', 'income', 'compensation', 'networth'])
const SENSITIVE_NUMERIC_FIELDS = new Set(['salary', 'income', 'compensation', 'networth', 'creditscore', 'ssn', 'age'])
const SENSITIVE_DATE_FIELDS = new Set(['birthdate', 'dateofbirth', 'dob'])

/**
 * Options controlling bucket width validation and narrow-bucket opt-in behavior.
 */
export interface IRangeBucketValidationOptions {
	minStep?: number
	minBucketWidth?: number
	allowNarrowStep?: boolean
	allowNarrowGranularity?: boolean
}

function normalizeFieldSegment(fieldName?: string): string | undefined {
	if (!fieldName || typeof fieldName !== 'string') return undefined
	const leaf = fieldName.split('.').pop() ?? fieldName
	return leaf.trim().toLowerCase()
}

/**
 * Validates a range bucket configuration against minimum width and sensitivity guards.
 * Throws `ERR_BUCKET_STEP_TOO_NARROW` when a numeric bucket width is invalid or narrower
 * than the configured minimum (`minStep` / `minBucketWidth`, defaulting to `DEFAULT_MIN_BUCKET_STEP` = 100)
 * unless `allowNarrowStep: true` is explicitly set (and `step > 0`).
 */
export function validateRangeBucketConfig(
	config: TRangeBucketConfig,
	fieldName?: string,
	options?: IRangeBucketValidationOptions
): void {
	if (!config || typeof config !== 'object') return

	const fieldLabel = fieldName ? ` on field "${fieldName}"` : ''
	const normalizedField = normalizeFieldSegment(fieldName)

	if (config.type === 'stepped') {
		const rawStep = config.step
		if (typeof rawStep !== 'number' || !Number.isFinite(rawStep) || rawStep <= 0) {
			throw new Error(
				`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Invalid stepped bucket width (${rawStep})${fieldLabel}. Step must be a finite number greater than 0.`
			)
		}

		const allowNarrow = Boolean(config.allowNarrowStep || options?.allowNarrowStep)
		const configuredMin = config.minStep ?? config.minBucketWidth ?? options?.minStep ?? options?.minBucketWidth
		const effectiveMinStep =
			typeof configuredMin === 'number' && Number.isFinite(configuredMin) && configuredMin > 0
				? configuredMin
				: DEFAULT_MIN_BUCKET_STEP

		if (rawStep <= 1 && !allowNarrow) {
			throw new Error(
				`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Stepped bucket width ${rawStep}${fieldLabel} creates 1:1 single-value shadow buckets that leak exact ordering and frequency distributions. Increase step to >= ${effectiveMinStep} or set allowNarrowStep: true.`
			)
		}

		if (rawStep < effectiveMinStep) {
			if (!allowNarrow) {
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Stepped bucket width ${rawStep}${fieldLabel} is below minimum width ${effectiveMinStep}. Micro-buckets reveal fine-grained value distributions (not zero-leakage). Increase step or pass allowNarrowStep: true / minStep.`
				)
			}
			console.warn(
				`[EncryptionProvider] Narrow shadow bucket width (${rawStep} < ${effectiveMinStep})${fieldLabel} enabled via allowNarrowStep. Deterministic shadow buckets leak ordering and frequency distributions.`
			)
		} else if (normalizedField && SENSITIVE_FINANCIAL_FIELDS.has(normalizedField) && rawStep < 10000) {
			console.warn(
				`[EncryptionProvider] Sensitive financial field "${fieldName}" configured with narrow stepped width (${rawStep}). Deterministic shadow buckets reveal salary/income distribution profiles; prefer broad tier bands ($25,000+) or unindexed AES-256-GCM.`
			)
		} else if (
			normalizedField &&
			SENSITIVE_NUMERIC_FIELDS.has(normalizedField) &&
			!SENSITIVE_FINANCIAL_FIELDS.has(normalizedField) &&
			rawStep < 10
		) {
			console.warn(
				`[EncryptionProvider] Sensitive field "${fieldName}" configured with narrow stepped width (${rawStep}). Prefer coarser buckets or unindexed AES-256-GCM.`
			)
		}
		return
	}

	if (config.type === 'tier' || config.type === 'threshold') {
		const thresholds = Array.isArray(config.thresholds) ? [...config.thresholds].sort((a, b) => a - b) : []
		if (thresholds.length < 2) return

		const allowNarrow = Boolean(config.allowNarrowStep || options?.allowNarrowStep)
		const configuredMin = config.minStep ?? config.minBucketWidth ?? options?.minStep ?? options?.minBucketWidth
		const effectiveMinStep =
			typeof configuredMin === 'number' && Number.isFinite(configuredMin) && configuredMin > 0
				? configuredMin
				: DEFAULT_MIN_BUCKET_STEP

		let minGap = Infinity
		for (let i = 0; i < thresholds.length - 1; i++) {
			const gap = thresholds[i + 1] - thresholds[i]
			if (gap > 0 && gap < minGap) {
				minGap = gap
			}
		}

		if (minGap !== Infinity && minGap < effectiveMinStep) {
			if (!allowNarrow) {
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Tier threshold gap ${minGap}${fieldLabel} is below minimum width ${effectiveMinStep}. Micro-tiers reveal fine-grained value distributions. Widen thresholds or pass allowNarrowStep: true / minStep.`
				)
			}
			console.warn(
				`[EncryptionProvider] Narrow tier bucket gap (${minGap} < ${effectiveMinStep})${fieldLabel} enabled via allowNarrowStep. Deterministic shadow buckets leak ordering and frequency distributions.`
			)
		} else if (normalizedField && SENSITIVE_FINANCIAL_FIELDS.has(normalizedField) && minGap !== Infinity && minGap < 10000) {
			console.warn(
				`[EncryptionProvider] Sensitive financial field "${fieldName}" configured with narrow tier gap (${minGap}). Prefer broad bands ($25,000+) or unindexed AES-256-GCM.`
			)
		}
		return
	}

	if (config.type === 'date') {
		const granularity = config.granularity ?? 'year'
		const allowNarrowGranularity = Boolean(config.allowNarrowGranularity || options?.allowNarrowGranularity)
		if (
			normalizedField &&
			SENSITIVE_DATE_FIELDS.has(normalizedField) &&
			(granularity === 'day' || granularity === 'week') &&
			!allowNarrowGranularity
		) {
			console.warn(
				`[EncryptionProvider] High-sensitivity date field "${fieldName}" uses fine '${granularity}' bucketing. Deterministic shadow buckets leak temporal profiles; prefer 'year' or 'quarter' granularity, or leave unindexed.`
			)
		}
	}
}

/**
 * Safely parses any date string, Unix timestamp (in seconds or ms), or Date instance.
 */
export function parseDateValue(val: any): Date | null {
	if (val === null || val === undefined || val === '') return null
	if (val instanceof Date) {
		return isNaN(val.getTime()) ? null : val
	}
	if (typeof val === 'number') {
		if (!Number.isFinite(val)) return null
		// Safely differentiate Unix timestamps in seconds (|val| < 1e10, covers ~1653..2286 in seconds)
		// from milliseconds (|val| >= 1e10, including negative pre-1973 ms timestamps such as 1960: -315619200000).
		const ms = Math.abs(val) < 1e10 ? val * 1000 : val
		const d = new Date(ms)
		return isNaN(d.getTime()) ? null : d
	}
	if (typeof val === 'string') {
		const trimmed = val.trim()
		if (!trimmed) return null

		// Parse timezone-naive ISO/SQL date & datetime strings deterministically in UTC
		// (e.g. '2023-05-15', '2023-05-15 00:30:00', '2023-05-15T00:30:00') so buckets do not shift by host TZ.
		const naiveIsoMatch = trimmed.match(
			/^(\d{4})[-/](\d{2})[-/](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?$/
		)
		if (naiveIsoMatch) {
			const [, y, m, day, hh = '00', mm = '00', ss = '00', frac = ''] = naiveIsoMatch
			const msStr = frac ? `.${frac.slice(0, 3).padEnd(3, '0')}` : ''
			const d = new Date(`${y}-${m}-${day}T${hh}:${mm}:${ss}${msStr}Z`)
			return isNaN(d.getTime()) ? null : d
		}

		// Explicit timezone offset / marker present (e.g. 'Z', '+03:00', '-0500', 'GMT', 'UTC')
		if (/(?:Z|[+-]\d{2}:?\d{2}|\b(?:GMT|UTC))\b\s*$/i.test(trimmed)) {
			const d = new Date(trimmed)
			return isNaN(d.getTime()) ? null : d
		}

		// Non-ISO date string without timezone specifier (e.g. 'May 15, 2023 00:30:00'): anchor to UTC
		const utcAnchored = new Date(`${trimmed} UTC`)
		if (!isNaN(utcAnchored.getTime())) {
			return utcAnchored
		}

		const d = new Date(trimmed)
		return isNaN(d.getTime()) ? null : d
	}
	return null
}

/**
 * Safely parses numbers from numbers or numeric strings (including currency/commas).
 */
export function parseNumericValue(val: any): number | null {
	if (val === null || val === undefined || val === '') return null
	if (typeof val === 'number') {
		return isNaN(val) ? null : val
	}
	if (typeof val === 'string') {
		const cleaned = val.replace(/[^0-9.-]+/g, '')
		if (!cleaned) return null
		const num = Number(cleaned)
		return isNaN(num) ? null : num
	}
	return null
}

/**
 * Computes an ISO 8601 week number and its Monday-Sunday bounding timestamps (in UTC).
 */
function getISOWeekBounds(date: Date): { year: number; week: number; minMs: number; maxMs: number } {
	const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
	// ISO day: 1 = Monday ... 7 = Sunday
	const dayOfWeek = d.getUTCDay() || 7
	// Thursday of this week determines the ISO year
	d.setUTCDate(d.getUTCDate() + 4 - dayOfWeek)
	const isoYear = d.getUTCFullYear()
	const yearStart = new Date(Date.UTC(isoYear, 0, 1))
	const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7)

	// Monday 00:00:00.000 UTC
	const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
	monday.setUTCDate(monday.getUTCDate() - dayOfWeek + 1)
	const minMs = monday.getTime()
	const maxMs = minMs + 7 * 86400000 - 1

	return { year: isoYear, week: weekNo, minMs, maxMs }
}

/**
 * Computes a deterministic string shadow bucket key for a date or timestamp.
 * Supported granularities: 'year', 'quarter', 'month', 'week', 'day'.
 */
export function computeDateBucket(val: any, granularity: TDateBucketGranularity = 'month'): string | undefined {
	const d = parseDateValue(val)
	if (!d) return undefined

	const year = d.getUTCFullYear()
	const month = d.getUTCMonth() + 1 // 1-12
	const day = d.getUTCDate()

	switch (granularity) {
		case 'year':
			return `${year}`
		case 'quarter': {
			const q = Math.floor((month - 1) / 3) + 1
			return `${year}-Q${q}`
		}
		case 'month': {
			return `${year}-${String(month).padStart(2, '0')}`
		}
		case 'week': {
			const { year: isoYear, week } = getISOWeekBounds(d)
			return `${isoYear}-W${String(week).padStart(2, '0')}`
		}
		case 'day': {
			return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
		}
		default:
			return `${year}-${String(month).padStart(2, '0')}`
	}
}

/**
 * Resolves the bounding interval [min, max] (in UTC milliseconds) for a given date bucket key.
 */
export function getDateBucketRange(
	bucketKey: string,
	granularity: TDateBucketGranularity = 'month'
): { min: number; max: number } | null {
	if (!bucketKey || typeof bucketKey !== 'string') return null

	try {
		if (granularity === 'year' || /^\d{4}$/.test(bucketKey)) {
			const year = parseInt(bucketKey, 10)
			return {
				min: Date.UTC(year, 0, 1, 0, 0, 0, 0),
				max: Date.UTC(year, 11, 31, 23, 59, 59, 999)
			}
		}

		if (granularity === 'quarter' || /^\d{4}-Q[1-4]$/.test(bucketKey)) {
			const [yStr, qStr] = bucketKey.split('-Q')
			const year = parseInt(yStr, 10)
			const q = parseInt(qStr, 10)
			const startMonth = (q - 1) * 3
			return {
				min: Date.UTC(year, startMonth, 1, 0, 0, 0, 0),
				max: Date.UTC(year, startMonth + 3, 1, 0, 0, 0, 0) - 1
			}
		}

		if (granularity === 'month' || /^\d{4}-\d{2}$/.test(bucketKey)) {
			const [yStr, mStr] = bucketKey.split('-')
			const year = parseInt(yStr, 10)
			const month = parseInt(mStr, 10) // 1-12
			return {
				min: Date.UTC(year, month - 1, 1, 0, 0, 0, 0),
				max: Date.UTC(year, month, 1, 0, 0, 0, 0) - 1
			}
		}

		if (granularity === 'week' || /^\d{4}-W\d{2}$/.test(bucketKey)) {
			const [yStr, wStr] = bucketKey.split('-W')
			const year = parseInt(yStr, 10)
			const week = parseInt(wStr, 10)
			// Jan 4 is always in ISO Week 1
			const jan4 = new Date(Date.UTC(year, 0, 4))
			const jan4Day = jan4.getUTCDay() || 7
			const week1MondayMs = jan4.getTime() - (jan4Day - 1) * 86400000
			const min = week1MondayMs + (week - 1) * 7 * 86400000
			const max = min + 7 * 86400000 - 1
			return { min, max }
		}

		if (granularity === 'day' || /^\d{4}-\d{2}-\d{2}$/.test(bucketKey)) {
			const [yStr, mStr, dStr] = bucketKey.split('-')
			const year = parseInt(yStr, 10)
			const month = parseInt(mStr, 10)
			const day = parseInt(dStr, 10)
			const min = Date.UTC(year, month - 1, day, 0, 0, 0, 0)
			return { min, max: min + 86400000 - 1 }
		}
	} catch {
		return null
	}
	return null
}

function _computeSteppedBucketCore(val: any, step: number, min: number = 0): string | undefined {
	const num = parseNumericValue(val)
	if (num === null || !step || step <= 0) return undefined

	const offset = num - min
	const stepIndex = Math.floor(offset / step)
	const lower = min + stepIndex * step
	const upper = lower + step - 1

	return `${lower}-${upper}`
}

/**
 * Computes a stepped numeric shadow bucket key (e.g. 10000 step -> '0-9999', '10000-19999').
 * Enforces `DEFAULT_MIN_BUCKET_STEP` (100) unless overridden via `options.minStep` / `options.minBucketWidth`
 * or opted in with `options.allowNarrowStep: true`.
 */
export function computeSteppedBucket(
	val: any,
	step: number,
	min: number = 0,
	options?: IRangeBucketValidationOptions & { fieldName?: string }
): string | undefined {
	validateRangeBucketConfig(
		{
			type: 'stepped',
			step,
			min,
			minStep: options?.minStep,
			minBucketWidth: options?.minBucketWidth,
			allowNarrowStep: options?.allowNarrowStep
		},
		options?.fieldName,
		options
	)
	return _computeSteppedBucketCore(val, step, min)
}

/**
 * Resolves the numeric interval [min, max] for a stepped bucket key.
 */
export function getSteppedBucketRange(bucketKey: string, step?: number): { min: number; max: number } | null {
	if (!bucketKey || typeof bucketKey !== 'string') return null
	const match = bucketKey.match(/^(-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)$/)
	if (!match) return null

	const lower = Number(match[1])
	const upper = Number(match[2])
	if (isNaN(lower) || isNaN(upper)) return null

	const max = step !== undefined && step > 0 ? lower + step : upper + 1
	return { min: lower, max }
}

function _computeTierBucketCore(val: any, rawThresholds: number[]): string | undefined {
	const num = parseNumericValue(val)
	if (num === null || !Array.isArray(rawThresholds) || rawThresholds.length === 0) return undefined

	const thresholds = [...rawThresholds].sort((a, b) => a - b)

	if (num < thresholds[0]) {
		return `<${thresholds[0]}`
	}

	for (let i = 0; i < thresholds.length - 1; i++) {
		if (num >= thresholds[i] && num < thresholds[i + 1]) {
			return `${thresholds[i]}-${thresholds[i + 1] - 1}`
		}
	}

	const last = thresholds[thresholds.length - 1]
	return `>=${last}`
}

/**
 * Computes a threshold / tier shadow bucket key (e.g. [0, 25000, 50000] -> '<0', '0-24999', '25000-49999', '>=50000').
 */
export function computeTierBucket(
	val: any,
	rawThresholds: number[],
	options?: IRangeBucketValidationOptions & { fieldName?: string }
): string | undefined {
	if (Array.isArray(rawThresholds) && rawThresholds.length > 0) {
		validateRangeBucketConfig(
			{
				type: 'tier',
				thresholds: rawThresholds,
				minStep: options?.minStep,
				minBucketWidth: options?.minBucketWidth,
				allowNarrowStep: options?.allowNarrowStep
			},
			options?.fieldName,
			options
		)
	}
	return _computeTierBucketCore(val, rawThresholds)
}

/**
 * Resolves the numeric interval [min, max] for a tier bucket key.
 */
export function getTierBucketRange(bucketKey: string, rawThresholds: number[]): { min: number; max: number } | null {
	if (!bucketKey || typeof bucketKey !== 'string' || !Array.isArray(rawThresholds) || rawThresholds.length === 0) {
		return null
	}
	const thresholds = [...rawThresholds].sort((a, b) => a - b)

	if (bucketKey.startsWith('<')) {
		const val = Number(bucketKey.slice(1))
		return isNaN(val) ? null : { min: -Infinity, max: val }
	}

	if (bucketKey.startsWith('>=')) {
		const val = Number(bucketKey.slice(2))
		return isNaN(val) ? null : { min: val, max: Infinity }
	}

	const match = bucketKey.match(/^(-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)$/)
	if (!match) return null

	const lower = Number(match[1])
	const upper = Number(match[2])
	const idx = thresholds.indexOf(lower)
	const max = idx !== -1 && idx < thresholds.length - 1 ? thresholds[idx + 1] : upper + 1

	return { min: lower, max }
}

/**
 * Computes a shadow range bucket key without re-running config validation (for internal loops
 * where config has already been validated at setup time).
 */
export function computeRangeBucketUnchecked(val: any, config: TRangeBucketConfig): string | undefined {
	if (!config || typeof config !== 'object') return undefined

	if (config.type === 'date') {
		return computeDateBucket(val, config.granularity)
	}

	if (config.type === 'stepped') {
		return _computeSteppedBucketCore(val, config.step, config.min)
	}

	if (config.type === 'tier' || (config as any).type === 'threshold') {
		return _computeTierBucketCore(val, config.thresholds)
	}

	return undefined
}

/**
 * Computes a shadow range bucket key for any value according to its configuration.
 * Validates the configuration via `validateRangeBucketConfig`.
 */
export function computeRangeBucket(
	val: any,
	config: TRangeBucketConfig,
	fieldName?: string,
	options?: IRangeBucketValidationOptions
): string | undefined {
	if (!config || typeof config !== 'object') return undefined
	validateRangeBucketConfig(config, fieldName, options)
	return computeRangeBucketUnchecked(val, config)
}

/**
 * Resolves the bounding interval [min, max] for any bucket key and configuration.
 */
export function getRangeBucketRange(
	bucketKey: string,
	config: TRangeBucketConfig
): { min: number; max: number } | null {
	if (!config || typeof config !== 'object' || !bucketKey) return null

	if (config.type === 'date') {
		return getDateBucketRange(bucketKey, config.granularity)
	}

	if (config.type === 'stepped') {
		return getSteppedBucketRange(bucketKey, config.step)
	}

	if (config.type === 'tier' || (config as any).type === 'threshold') {
		return getTierBucketRange(bucketKey, config.thresholds)
	}

	return null
}

/**
 * Comparator for stepped numeric shadow bucket keys (e.g. `'25000-49999'` vs `'100000-124999'`).
 * Orders buckets mathematically by their lower bound (and upper bound as tie-breaker) rather than ASCII order.
 */
export function compareSteppedBuckets(a: string, b: string): number {
	if (a === b) return 0
	const rangeA = getSteppedBucketRange(a)
	const rangeB = getSteppedBucketRange(b)
	if (rangeA && rangeB) {
		if (rangeA.min !== rangeB.min) return rangeA.min < rangeB.min ? -1 : 1
		if (rangeA.max !== rangeB.max) return rangeA.max < rangeB.max ? -1 : 1
		return 0
	}
	if (rangeA) return -1
	if (rangeB) return 1
	return a < b ? -1 : a > b ? 1 : 0
}

/**
 * Compares two shadow bucket values (or resolved sort values) numerically/chronologically
 * using the configured TRangeBucketConfig (supports stepped, tier, and date buckets).
 */
export function compareRangeBuckets(a: any, b: any, config?: TRangeBucketConfig): number {
	if (a === b) return 0
	if (typeof a === 'number' && typeof b === 'number') {
		return a < b ? -1 : a > b ? 1 : 0
	}
	if (typeof a === 'string' && typeof b === 'string') {
		if (config) {
			const rangeA = getRangeBucketRange(a, config)
			const rangeB = getRangeBucketRange(b, config)
			if (rangeA && rangeB) {
				if (rangeA.min !== rangeB.min) return rangeA.min < rangeB.min ? -1 : 1
				if (rangeA.max !== rangeB.max) return rangeA.max < rangeB.max ? -1 : 1
				return 0
			}
		} else {
			return compareSteppedBuckets(a, b)
		}
	}
	return a < b ? -1 : a > b ? 1 : 0
}

/**
 * Checks whether an interval [min, max] satisfies the given query comparison operator and target value.
 */
function isIntervalMatchingOperator(
	interval: { min: number; max: number },
	operator: string,
	targetVal: any,
	isDate: boolean
): boolean {
	const op = String(operator).toLowerCase().trim()

	if (op === EDataFilterOperator.Between) {
		let v1: number | null = null
		let v2: number | null = null

		if (Array.isArray(targetVal)) {
			v1 = isDate ? parseDateValue(targetVal[0])?.getTime() ?? null : parseNumericValue(targetVal[0])
			v2 = isDate ? parseDateValue(targetVal[1])?.getTime() ?? null : parseNumericValue(targetVal[1])
		} else if (targetVal && typeof targetVal === 'object') {
			const keys = Object.keys(targetVal)
			if (keys.length >= 2) {
				v1 = isDate ? parseDateValue(targetVal[keys[0]])?.getTime() ?? null : parseNumericValue(targetVal[keys[0]])
				v2 = isDate ? parseDateValue(targetVal[keys[1]])?.getTime() ?? null : parseNumericValue(targetVal[keys[1]])
			}
		}

		if (v1 === null || v2 === null) return true // Unbounded or malformed: allow candidate
		const minTarget = Math.min(v1, v2)
		const maxTarget = Math.max(v1, v2)
		return interval.max >= minTarget && interval.min <= maxTarget
	}

	if (op === EDataFilterOperator.In) {
		if (Array.isArray(targetVal) || targetVal instanceof Set) {
			const items = Array.from(targetVal)
			for (const item of items) {
				const num = isDate ? parseDateValue(item)?.getTime() ?? null : parseNumericValue(item)
				if (num !== null && interval.min <= num && interval.max >= num) {
					return true
				}
			}
			return false
		}
	}

	const num = isDate ? parseDateValue(targetVal)?.getTime() ?? null : parseNumericValue(targetVal)
	if (num === null) return true // Pass through if target cannot be parsed

	switch (op) {
		case EDataFilterOperator.GreaterThan:
		case 'gt':
			return interval.max > num
		case EDataFilterOperator.GreaterThanOrEqual:
		case 'gte':
			return interval.max >= num
		case EDataFilterOperator.LessThan:
		case 'lt':
			return interval.min < num
		case EDataFilterOperator.LessThanOrEqual:
		case 'lte':
			return interval.min <= num
		case EDataFilterOperator.Equal:
		case '===':
		case 'eq':
			return interval.min <= num && interval.max >= num
		case EDataFilterOperator.NotEqual:
		case '!==':
		case 'ne':
		case EDataFilterOperator.NotIn:
			// Coarse range buckets almost always contain values that are != targetVal
			return true
		default:
			return true
	}
}

/**
 * Checks whether an interval [min, max] fully satisfies the given query comparison operator and target value
 * across all points in the interval (i.e. every point in [min, max] satisfies the condition).
 */
export function isIntervalFullyMatchingOperator(
	interval: { min: number; max: number },
	operator: string,
	targetVal: any,
	isDate: boolean
): boolean {
	const op = String(operator).toLowerCase().trim()
	const num = isDate ? parseDateValue(targetVal)?.getTime() ?? null : parseNumericValue(targetVal)
	if (num === null) return false

	switch (op) {
		case EDataFilterOperator.GreaterThan:
		case 'gt':
			return interval.min > num
		case EDataFilterOperator.GreaterThanOrEqual:
		case 'gte':
			return interval.min >= num
		case EDataFilterOperator.LessThan:
		case 'lt':
			return interval.max < num
		case EDataFilterOperator.LessThanOrEqual:
		case 'lte':
			return interval.max <= num
		case EDataFilterOperator.Equal:
		case '===':
		case 'eq':
			return interval.min === num && interval.max === num
		case EDataFilterOperator.Between: {
			let v1: number | null = null
			let v2: number | null = null
			if (Array.isArray(targetVal)) {
				v1 = isDate ? parseDateValue(targetVal[0])?.getTime() ?? null : parseNumericValue(targetVal[0])
				v2 = isDate ? parseDateValue(targetVal[1])?.getTime() ?? null : parseNumericValue(targetVal[1])
			} else if (targetVal && typeof targetVal === 'object') {
				v1 = isDate
					? (parseDateValue(targetVal.min ?? targetVal.gte ?? targetVal.gt ?? targetVal.from)?.getTime() ?? null)
					: parseNumericValue(targetVal.min ?? targetVal.gte ?? targetVal.gt ?? targetVal.from)
				v2 = isDate
					? (parseDateValue(targetVal.max ?? targetVal.lte ?? targetVal.lt ?? targetVal.to)?.getTime() ?? null)
					: parseNumericValue(targetVal.max ?? targetVal.lte ?? targetVal.lt ?? targetVal.to)
			}
			if (v1 === null || v2 === null) return false
			const minTarget = Math.min(v1, v2)
			const maxTarget = Math.max(v1, v2)
			return interval.min >= minTarget && interval.max <= maxTarget
		}
		default:
			return false
	}
}

/**
 * Generates an ordered sequence of date bucket keys spanning from startDate to endDate.
 */
function generateDateBucketSequence(
	startDate: Date,
	endDate: Date,
	granularity: TDateBucketGranularity = 'month',
	maxBuckets = 50
): Set<string> {
	const buckets = new Set<string>()
	let cur = new Date(startDate.getTime())
	const endMs = endDate.getTime()
	let count = 0

	while (cur.getTime() <= endMs && count < maxBuckets) {
		const b = computeDateBucket(cur, granularity)
		if (b) buckets.add(b)
		count++

		switch (granularity) {
			case 'year':
				cur = new Date(Date.UTC(cur.getUTCFullYear() + 1, 0, 1))
				break
			case 'quarter':
				cur = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 3, 1))
				break
			case 'month':
				cur = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 1))
				break
			case 'week':
				cur = new Date(cur.getTime() + 7 * 86400000)
				break
			case 'day':
				cur = new Date(cur.getTime() + 86400000)
				break
			default:
				cur = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 1))
				break
		}
	}
	return buckets
}

/**
 * Resolves the set of eligible shadow bucket keys that satisfy a given range comparison query.
 *
 * @param operator - Range operator: '>', '>=', '<', '<=', 'between', '==', '!=', 'in'
 * @param targetValue - Plaintext target comparison value (number, date string, timestamp, or tuple for between)
 * @param config - Range bucketing configuration ('date', 'stepped', or 'tier')
 * @param knownBuckets - Optional iterable of all unique bucket keys present in the indexed dataset
 */
export function resolveBucketsForRangeUnchecked(
	operator: string,
	targetValue: any,
	config: TRangeBucketConfig,
	knownBuckets?: Iterable<string>
): Set<string> {
	const matching = new Set<string>()
	if (!config || typeof config !== 'object') return matching

	const isDate = config.type === 'date'
	const op = String(operator).toLowerCase().trim()

	// If known buckets are supplied, evaluate candidate status on each existing bucket
	if (knownBuckets) {
		for (const bucketKey of knownBuckets) {
			const interval = getRangeBucketRange(bucketKey, config)
			if (!interval) continue
			if (isIntervalMatchingOperator(interval, operator, targetValue, isDate)) {
				matching.add(bucketKey)
			}
		}
		return matching
	}

	// ── 1. Tier / Threshold bucketing without knownBuckets ──
	if (config.type === 'tier' || (config as any).type === 'threshold') {
		const rawTier = config as ITierRangeBucketConfig
		const thresholds = [...rawTier.thresholds].sort((a, b) => a - b)
		const candidateKeys: string[] = [
			`<${thresholds[0]}`,
			...thresholds.slice(0, -1).map((t, i) => `${t}-${thresholds[i + 1] - 1}`),
			`>=${thresholds[thresholds.length - 1]}`
		]
		for (const key of candidateKeys) {
			const interval = getTierBucketRange(key, rawTier.thresholds)
			if (interval && isIntervalMatchingOperator(interval, operator, targetValue, false)) {
				matching.add(key)
			}
		}
		return matching
	}

	// ── 2. Discrete equality & IN membership ──
	if (op === EDataFilterOperator.Equal || op === '===' || op === 'eq') {
		const singleBucket = computeRangeBucketUnchecked(targetValue, config)
		if (singleBucket) matching.add(singleBucket)
		return matching
	}

	if (op === EDataFilterOperator.In && (Array.isArray(targetValue) || targetValue instanceof Set)) {
		const items = Array.isArray(targetValue) ? targetValue : Array.from(targetValue)
		for (const item of items) {
			const b = computeRangeBucketUnchecked(item, config)
			if (b) matching.add(b)
		}
		return matching
	}

	// ── 3. Stepped numeric bucketing without knownBuckets ──
	if (config.type === 'stepped') {
		const step = config.step
		if (!step || step <= 0) return matching

		const baseMin = config.min ?? (config as any).floor ?? 0
		const DEFAULT_MAX_STEPS = 50

		const isGt = op === EDataFilterOperator.GreaterThan || op === 'gt'
		const isGte = op === EDataFilterOperator.GreaterThanOrEqual || op === 'gte'
		const isLt = op === EDataFilterOperator.LessThan || op === 'lt'
		const isLte = op === EDataFilterOperator.LessThanOrEqual || op === 'lte'
		const isBetween = op === EDataFilterOperator.Between || op === 'between'
		const isNeq = op === EDataFilterOperator.NotEqual || op === '!==' || op === 'ne' || op === EDataFilterOperator.NotIn || op === 'nin'

		if (isBetween) {
			let v1: number | null = null
			let v2: number | null = null
			if (Array.isArray(targetValue)) {
				v1 = parseNumericValue(targetValue[0])
				v2 = parseNumericValue(targetValue[1])
			} else if (targetValue && typeof targetValue === 'object') {
				v1 = parseNumericValue(targetValue.min ?? targetValue.gte ?? targetValue.gt ?? targetValue.from ?? targetValue.start ?? Object.values(targetValue)[0])
				v2 = parseNumericValue(targetValue.max ?? targetValue.lte ?? targetValue.lt ?? targetValue.to ?? targetValue.end ?? Object.values(targetValue)[1])
			}
			if (v1 !== null && v2 !== null) {
				const min = Math.min(v1, v2)
				const max = Math.max(v1, v2)
				const startIdx = Math.floor((min - baseMin) / step)
				const endIdx = Math.floor((max - baseMin) / step)
				for (let idx = startIdx; idx <= endIdx; idx++) {
					const lower = baseMin + idx * step
					matching.add(`${lower}-${lower + step - 1}`)
				}
			}
			return matching
		}

		const num = parseNumericValue(targetValue)
		if (num !== null) {
			const targetIdx = Math.floor((num - baseMin) / step)

			if (isGt || isGte) {
				const startIdx = targetIdx
				const maxIdx = config.max !== undefined || (config as any).ceiling !== undefined
					? Math.floor(((config.max ?? (config as any).ceiling!) - baseMin) / step)
					: startIdx + DEFAULT_MAX_STEPS - 1
				for (let idx = startIdx; idx <= maxIdx; idx++) {
					const lower = baseMin + idx * step
					matching.add(`${lower}-${lower + step - 1}`)
				}
				return matching
			}

			if (isLt || isLte) {
				const endIdx = targetIdx
				const minIdx = config.min !== undefined || (config as any).floor !== undefined
					? Math.floor(((config.min ?? (config as any).floor!) - baseMin) / step)
					: Math.max(0, targetIdx - DEFAULT_MAX_STEPS + 1)
				for (let idx = minIdx; idx <= endIdx; idx++) {
					const lower = baseMin + idx * step
					matching.add(`${lower}-${lower + step - 1}`)
				}
				return matching
			}

			if (isNeq) {
				// Coarse range buckets around target value
				const startIdx = Math.max(0, targetIdx - Math.floor(DEFAULT_MAX_STEPS / 2))
				const endIdx = startIdx + DEFAULT_MAX_STEPS - 1
				for (let idx = startIdx; idx <= endIdx; idx++) {
					const lower = baseMin + idx * step
					matching.add(`${lower}-${lower + step - 1}`)
				}
				return matching
			}
		}

		return matching
	}

	// ── 4. Date bucketing without knownBuckets ──
	if (config.type === 'date') {
		const granularity = config.granularity ?? 'month'
		const isGt = op === EDataFilterOperator.GreaterThan || op === 'gt'
		const isGte = op === EDataFilterOperator.GreaterThanOrEqual || op === 'gte'
		const isLt = op === EDataFilterOperator.LessThan || op === 'lt'
		const isLte = op === EDataFilterOperator.LessThanOrEqual || op === 'lte'
		const isBetween = op === EDataFilterOperator.Between || op === 'between'

		if (isBetween) {
			let d1: Date | null = null
			let d2: Date | null = null
			if (Array.isArray(targetValue)) {
				d1 = parseDateValue(targetValue[0])
				d2 = parseDateValue(targetValue[1])
			} else if (targetValue && typeof targetValue === 'object') {
				d1 = parseDateValue(targetValue.min ?? targetValue.gte ?? targetValue.gt ?? targetValue.from ?? targetValue.start ?? Object.values(targetValue)[0])
				d2 = parseDateValue(targetValue.max ?? targetValue.lte ?? targetValue.lt ?? targetValue.to ?? targetValue.end ?? Object.values(targetValue)[1])
			}
			if (d1 && d2) {
				const start = d1.getTime() <= d2.getTime() ? d1 : d2
				const end = d1.getTime() <= d2.getTime() ? d2 : d1
				return generateDateBucketSequence(start, end, granularity, 100)
			}
			return matching
		}

		const d = parseDateValue(targetValue)
		if (d) {
			if (isGt || isGte) {
				const endYears = 5
				const maxDate = config.maxDate ? parseDateValue(config.maxDate) : null
				const endDate = maxDate ?? new Date(Date.UTC(d.getUTCFullYear() + endYears, d.getUTCMonth(), d.getUTCDate()))
				return generateDateBucketSequence(d, endDate, granularity, 60)
			}

			if (isLt || isLte) {
				const startYears = 5
				const minDate = config.minDate ? parseDateValue(config.minDate) : null
				const startDate = minDate ?? new Date(Date.UTC(d.getUTCFullYear() - startYears, d.getUTCMonth(), d.getUTCDate()))
				return generateDateBucketSequence(startDate, d, granularity, 60)
			}
		}

		return matching
	}

	return matching
}

/**
 * Resolves all candidate shadow bucket keys for a filter operator and target value.
 * Validates the range bucket configuration via `validateRangeBucketConfig`.
 */
export function resolveBucketsForRange(
	operator: string,
	targetValue: any,
	config: TRangeBucketConfig,
	knownBuckets?: Iterable<string>,
	fieldName?: string,
	options?: IRangeBucketValidationOptions
): Set<string> {
	if (!config || typeof config !== 'object') return new Set()
	validateRangeBucketConfig(config, fieldName, options)
	return resolveBucketsForRangeUnchecked(operator, targetValue, config, knownBuckets)
}
