import { EDataFilterOperator } from '../types'
import type {
	TRangeBucketConfig,
	TDateBucketGranularity,
	IDateRangeBucketConfig,
	ISteppedRangeBucketConfig,
	ITierRangeBucketConfig
} from '../types/encryption/search'

/**
 * Default minimum numeric bucket width enforced for non-sensitive fields to prevent
 * micro-bucketing (which approaches 1:1 deterministic equality leakage / exact value recovery).
 */
export const DEFAULT_MIN_BUCKET_STEP = 100

/**
 * Safety upper bound on generated candidate buckets for unbounded/huge ranges so
 * malformed extreme bounds fail loudly with `ERR_BUCKET_RANGE_UNBOUNDED` instead of OOMing.
 */
const MAX_GENERATED_BUCKETS = 100_000

/**
 * High-sensitivity personal and demographic fields where deterministic shadow-bucket
 * range indexes are prohibited by default (`ERR_RANGE_BUCKET_SENSITIVE_FIELD`) unless
 * `allowSensitiveBucket: true` is explicitly configured and per-class floors are respected.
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

export interface ISensitiveFieldPolicyRule {
	readonly classification: 'financial' | 'identifier' | 'creditScore' | 'age' | 'sensitiveDate'
	readonly minStep?: number
	readonly allowedGranularities?: readonly TDateBucketGranularity[]
}

/**
 * Per-class range bucket security policy (`rangeBucketPolicy`).
 *
 * Sensitive fields throw `ERR_RANGE_BUCKET_SENSITIVE_FIELD` by default unless `allowSensitiveBucket: true`
 * is explicitly set. Even with `allowSensitiveBucket: true`, each class enforces a minimum floor
 * (cannot be weakened by `minStep`) unless `allowNarrowStep: true` / `allowNarrowGranularity: true` is passed.
 */
export const RANGE_BUCKET_POLICY = {
	defaultMinStep: DEFAULT_MIN_BUCKET_STEP,
	classes: {
		financial: {
			fields: new Set(['salary', 'income', 'compensation', 'networth']),
			minStep: 10_000
		},
		identifier: {
			fields: new Set(['ssn']),
			minStep: 1_000_000
		},
		creditScore: {
			fields: new Set(['creditscore']),
			minStep: 100
		},
		age: {
			fields: new Set(['age']),
			minStep: 10
		},
		sensitiveDate: {
			fields: new Set(['birthdate', 'dateofbirth', 'dob']),
			allowedGranularities: ['year', 'quarter'] as readonly TDateBucketGranularity[]
		}
	}
} as const

/** Alias for `RANGE_BUCKET_POLICY`. */
export const rangeBucketPolicy = RANGE_BUCKET_POLICY

/**
 * Options controlling bucket width validation, sensitive-field opt-in, and narrow-bucket opt-in behavior.
 */
export interface IRangeBucketValidationOptions {
	minStep?: number
	minBucketWidth?: number
	allowNarrowStep?: boolean
	allowNarrowGranularity?: boolean
	/** Explicit opt-in required to use range bucketing on fields in `SENSITIVE_RANGE_BUCKET_FIELDS`. */
	allowSensitiveBucket?: boolean
}

function normalizeFieldSegment(fieldName?: string): string | undefined {
	if (!fieldName || typeof fieldName !== 'string') return undefined
	const leaf = fieldName.split('.').pop() ?? fieldName
	return leaf.trim().toLowerCase().replace(/[_-]/g, '')
}

function getSensitiveFieldPolicy(normalizedField?: string): ISensitiveFieldPolicyRule | null {
	if (!normalizedField) return null
	const { classes } = RANGE_BUCKET_POLICY
	if (classes.financial.fields.has(normalizedField)) {
		return { classification: 'financial', minStep: classes.financial.minStep }
	}
	if (classes.identifier.fields.has(normalizedField)) {
		return { classification: 'identifier', minStep: classes.identifier.minStep }
	}
	if (classes.creditScore.fields.has(normalizedField)) {
		return { classification: 'creditScore', minStep: classes.creditScore.minStep }
	}
	if (classes.age.fields.has(normalizedField)) {
		return { classification: 'age', minStep: classes.age.minStep }
	}
	if (classes.sensitiveDate.fields.has(normalizedField)) {
		return { classification: 'sensitiveDate', allowedGranularities: classes.sensitiveDate.allowedGranularities }
	}
	return null
}

function resolveNumericValidationParams(
	config: ISteppedRangeBucketConfig | ITierRangeBucketConfig,
	policy: ISensitiveFieldPolicyRule | null,
	options?: IRangeBucketValidationOptions
): { allowNarrow: boolean; effectiveMinStep: number; classFloor?: number } {
	const allowNarrow = Boolean(config.allowNarrowStep || options?.allowNarrowStep)
	const configuredMin = config.minStep ?? config.minBucketWidth ?? options?.minStep ?? options?.minBucketWidth
	const hasConfiguredMin = typeof configuredMin === 'number' && Number.isFinite(configuredMin) && configuredMin > 0

	if (policy?.minStep !== undefined) {
		const requestedMin = hasConfiguredMin ? configuredMin! : policy.minStep
		return {
			allowNarrow,
			effectiveMinStep: Math.max(policy.minStep, requestedMin),
			classFloor: policy.minStep
		}
	}

	return {
		allowNarrow,
		effectiveMinStep: hasConfiguredMin ? configuredMin! : DEFAULT_MIN_BUCKET_STEP
	}
}

/**
 * Validates a range bucket configuration against `rangeBucketPolicy` sensitivity and per-class floor rules.
 *
 * - Throws `ERR_RANGE_BUCKET_SENSITIVE_FIELD` for fields in `SENSITIVE_RANGE_BUCKET_FIELDS` unless
 *   `allowSensitiveBucket: true` is set on `config` or `options`.
 * - Throws `ERR_BUCKET_STEP_TOO_NARROW` when a numeric bucket width/gap is below the effective floor
 *   (per-class floor for sensitive fields, or `minStep` / `DEFAULT_MIN_BUCKET_STEP` = 100 otherwise)
 *   unless `allowNarrowStep: true` is explicitly set (and `step > 0`).
 * - Throws `ERR_BUCKET_STEP_TOO_NARROW` when a sensitive date field uses fine granularity (`'month'`, `'week'`, `'day'`)
 *   unless `allowNarrowGranularity: true` is explicitly set.
 */
export function validateRangeBucketConfig(
	config: TRangeBucketConfig,
	fieldName?: string,
	options?: IRangeBucketValidationOptions
): void {
	if (!config || typeof config !== 'object') return

	const fieldLabel = fieldName ? ` on field "${fieldName}"` : ''
	const normalizedField = normalizeFieldSegment(fieldName)
	const policy = getSensitiveFieldPolicy(normalizedField)

	if (policy) {
		const allowSensitive = Boolean((config as any).allowSensitiveBucket || options?.allowSensitiveBucket)
		if (!allowSensitive) {
			throw new Error(
				`[EncryptionProvider] ERR_RANGE_BUCKET_SENSITIVE_FIELD: Range bucketing${fieldLabel} (${policy.classification}) is prohibited by default due to distribution-profiling and order-inference leakage. Keep "${fieldName}" unindexed (AES-256-GCM) or explicitly opt in with allowSensitiveBucket: true.`
			)
		}
	}

	if (config.type === 'stepped') {
		const rawStep = config.step
		if (typeof rawStep !== 'number' || !Number.isFinite(rawStep) || rawStep <= 0) {
			throw new Error(
				`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Invalid stepped bucket width (${rawStep})${fieldLabel}. Step must be a finite number greater than 0.`
			)
		}

		const { allowNarrow, effectiveMinStep, classFloor } = resolveNumericValidationParams(config, policy, options)

		if (rawStep <= 1 && !allowNarrow) {
			throw new Error(
				`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Stepped bucket width ${rawStep}${fieldLabel} creates 1:1 single-value shadow buckets that leak exact ordering and frequency distributions. Increase step to >= ${effectiveMinStep} or set allowNarrowStep: true.`
			)
		}

		if (rawStep < effectiveMinStep) {
			if (!allowNarrow) {
				const floorMsg = classFloor !== undefined
					? `per-class minimum floor ${effectiveMinStep} (${policy!.classification})`
					: `minimum width ${effectiveMinStep}`
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Stepped bucket width ${rawStep}${fieldLabel} is below ${floorMsg}. Micro-buckets reveal fine-grained value distributions (not zero-leakage). Increase step or pass allowNarrowStep: true.`
				)
			}
			console.warn(
				`[EncryptionProvider] Narrow shadow bucket width (${rawStep} < ${effectiveMinStep})${fieldLabel} enabled via allowNarrowStep. Deterministic shadow buckets leak ordering and frequency distributions.`
			)
		}
		return
	}

	if (config.type === 'tier' || (config as any).type === 'threshold') {
		const tierConfig = config as ITierRangeBucketConfig
		const thresholds = Array.isArray(tierConfig.thresholds) ? [...tierConfig.thresholds].sort((a, b) => a - b) : []
		if (thresholds.length < 2) return

		const { allowNarrow, effectiveMinStep, classFloor } = resolveNumericValidationParams(tierConfig, policy, options)

		let minGap = Infinity
		for (let i = 0; i < thresholds.length - 1; i++) {
			const gap = thresholds[i + 1] - thresholds[i]
			if (gap > 0 && gap < minGap) {
				minGap = gap
			}
		}

		if (minGap !== Infinity && minGap < effectiveMinStep) {
			if (!allowNarrow) {
				const floorMsg = classFloor !== undefined
					? `per-class minimum floor ${effectiveMinStep} (${policy!.classification})`
					: `minimum width ${effectiveMinStep}`
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Tier threshold gap ${minGap}${fieldLabel} is below ${floorMsg}. Micro-tiers reveal fine-grained value distributions. Widen thresholds or pass allowNarrowStep: true.`
				)
			}
			console.warn(
				`[EncryptionProvider] Narrow tier bucket gap (${minGap} < ${effectiveMinStep})${fieldLabel} enabled via allowNarrowStep. Deterministic shadow buckets leak ordering and frequency distributions.`
			)
		}
		return
	}

	if (config.type === 'date') {
		const granularity = config.granularity ?? 'month'
		const allowNarrowGranularity = Boolean(config.allowNarrowGranularity || options?.allowNarrowGranularity)
		if (
			policy?.allowedGranularities &&
			!policy.allowedGranularities.includes(granularity)
		) {
			if (!allowNarrowGranularity) {
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Sensitive date field "${fieldName}" cannot use '${granularity}' granularity (allowed: ${policy.allowedGranularities.join(', ')}). Use 'year' or 'quarter', or pass allowNarrowGranularity: true.`
				)
			}
			console.warn(
				`[EncryptionProvider] High-sensitivity date field "${fieldName}" uses fine '${granularity}' bucketing via allowNarrowGranularity. Deterministic shadow buckets leak temporal profiles; prefer 'year' or 'quarter' granularity, or leave unindexed.`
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

type TDirectBucketValidationArg = string | (IRangeBucketValidationOptions & { fieldName?: string })

function resolveDirectBucketValidation(
	optionsOrFieldName?: TDirectBucketValidationArg,
	maybeOptions?: IRangeBucketValidationOptions
): { fieldName?: string; options?: IRangeBucketValidationOptions } {
	if (typeof optionsOrFieldName === 'string') {
		return { fieldName: optionsOrFieldName, options: maybeOptions }
	}
	return { fieldName: optionsOrFieldName?.fieldName, options: optionsOrFieldName ?? maybeOptions }
}

/**
 * Computes a deterministic string shadow bucket key for a date or timestamp.
 * Supported granularities: 'year', 'quarter', 'month', 'week', 'day'.
 * Validates sensitive-field and granularity rules when `fieldName` or `options` are provided.
 */
export function computeDateBucket(
	val: any,
	granularity: TDateBucketGranularity = 'month',
	optionsOrFieldName?: TDirectBucketValidationArg,
	maybeOptions?: IRangeBucketValidationOptions
): string | undefined {
	if (optionsOrFieldName !== undefined || maybeOptions !== undefined) {
		const { fieldName, options } = resolveDirectBucketValidation(optionsOrFieldName, maybeOptions)
		validateRangeBucketConfig(
			{
				type: 'date',
				granularity,
				allowNarrowGranularity: options?.allowNarrowGranularity,
				allowSensitiveBucket: options?.allowSensitiveBucket
			},
			fieldName,
			options
		)
	}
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
 * Enforces `rangeBucketPolicy` sensitive-field checks and per-class minimum floors
 * (`DEFAULT_MIN_BUCKET_STEP` = 100 for non-sensitive fields) unless overridden via options.
 */
export function computeSteppedBucket(
	val: any,
	step: number,
	min: number = 0,
	optionsOrFieldName?: TDirectBucketValidationArg,
	maybeOptions?: IRangeBucketValidationOptions
): string | undefined {
	const { fieldName, options } = resolveDirectBucketValidation(optionsOrFieldName, maybeOptions)
	validateRangeBucketConfig(
		{
			type: 'stepped',
			step,
			min,
			minStep: options?.minStep,
			minBucketWidth: options?.minBucketWidth,
			allowNarrowStep: options?.allowNarrowStep,
			allowSensitiveBucket: options?.allowSensitiveBucket
		},
		fieldName,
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
 * Enforces `rangeBucketPolicy` sensitive-field checks and per-class minimum threshold gap floors.
 */
export function computeTierBucket(
	val: any,
	rawThresholds: number[],
	optionsOrFieldName?: TDirectBucketValidationArg,
	maybeOptions?: IRangeBucketValidationOptions
): string | undefined {
	const { fieldName, options } = resolveDirectBucketValidation(optionsOrFieldName, maybeOptions)
	if ((Array.isArray(rawThresholds) && rawThresholds.length > 0) || fieldName) {
		validateRangeBucketConfig(
			{
				type: 'tier',
				thresholds: Array.isArray(rawThresholds) ? rawThresholds : [],
				minStep: options?.minStep,
				minBucketWidth: options?.minBucketWidth,
				allowNarrowStep: options?.allowNarrowStep,
				allowSensitiveBucket: options?.allowSensitiveBucket
			},
			fieldName,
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

function extractBetweenBounds(targetVal: any, isDate: boolean): { min: number | null; max: number | null } {
	const parse = (v: any): number | null =>
		isDate ? (parseDateValue(v)?.getTime() ?? null) : parseNumericValue(v)

	if (Array.isArray(targetVal)) {
		return { min: parse(targetVal[0]), max: parse(targetVal[1]) }
	}
	if (targetVal && typeof targetVal === 'object') {
		const rawMin = targetVal.min ?? targetVal.gte ?? targetVal.gt ?? targetVal.from ?? targetVal.start
		const rawMax = targetVal.max ?? targetVal.lte ?? targetVal.lt ?? targetVal.to ?? targetVal.end
		if (rawMin !== undefined || rawMax !== undefined) {
			return { min: parse(rawMin), max: parse(rawMax) }
		}
		const values = Object.values(targetVal)
		if (values.length >= 2) {
			return { min: parse(values[0]), max: parse(values[1]) }
		}
	}
	return { min: null, max: null }
}

function isNotEqualOrNotInOp(op: string): boolean {
	return (
		op === EDataFilterOperator.NotEqual ||
		op === '!==' ||
		op === 'ne' ||
		op === EDataFilterOperator.NotIn ||
		op === 'notin'
	)
}

/**
 * Checks whether an interval [min, max] satisfies the given query comparison operator and target value.
 */
export function isIntervalMatchingOperator(
	interval: { min: number; max: number },
	operator: string,
	targetVal: any,
	isDate: boolean
): boolean {
	const op = String(operator).toLowerCase().trim()

	// Coarse range buckets almost always contain values that are != / not in targetVal
	if (isNotEqualOrNotInOp(op)) {
		return true
	}

	if (op === EDataFilterOperator.Between || op === 'between') {
		const { min: v1, max: v2 } = extractBetweenBounds(targetVal, isDate)
		if (v1 !== null && v2 !== null) {
			const minTarget = Math.min(v1, v2)
			const maxTarget = Math.max(v1, v2)
			return interval.max >= minTarget && interval.min <= maxTarget
		}
		if (v1 !== null) return interval.max >= v1
		if (v2 !== null) return interval.min <= v2
		return true
	}

	if (op === EDataFilterOperator.In || op === 'in') {
		if (Array.isArray(targetVal) || targetVal instanceof Set) {
			const items = Array.from(targetVal)
			for (const item of items) {
				const num = isDate ? (parseDateValue(item)?.getTime() ?? null) : parseNumericValue(item)
				if (num !== null && interval.min <= num && interval.max >= num) {
					return true
				}
			}
			return false
		}
	}

	const num = isDate ? (parseDateValue(targetVal)?.getTime() ?? null) : parseNumericValue(targetVal)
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
		case EDataFilterOperator.In:
		case 'in':
			return interval.min <= num && interval.max >= num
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
	if (op === EDataFilterOperator.Between || op === 'between') {
		const { min: v1, max: v2 } = extractBetweenBounds(targetVal, isDate)
		if (v1 === null || v2 === null) return false
		const minTarget = Math.min(v1, v2)
		const maxTarget = Math.max(v1, v2)
		return interval.min >= minTarget && interval.max <= maxTarget
	}

	const num = isDate ? (parseDateValue(targetVal)?.getTime() ?? null) : parseNumericValue(targetVal)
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
		default:
			return false
	}
}

function getBucketStartDate(date: Date, granularity: TDateBucketGranularity): Date {
	switch (granularity) {
		case 'year':
			return new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
		case 'quarter':
			return new Date(Date.UTC(date.getUTCFullYear(), Math.floor(date.getUTCMonth() / 3) * 3, 1))
		case 'month':
			return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
		case 'week':
			return new Date(getISOWeekBounds(date).minMs)
		case 'day':
			return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
		default:
			return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
	}
}

function advanceBucketStartDate(cur: Date, granularity: TDateBucketGranularity): Date {
	switch (granularity) {
		case 'year':
			return new Date(Date.UTC(cur.getUTCFullYear() + 1, 0, 1))
		case 'quarter':
			return new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 3, 1))
		case 'month':
			return new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 1))
		case 'week':
			return new Date(cur.getTime() + 7 * 86400000)
		case 'day':
			return new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth(), cur.getUTCDate() + 1))
		default:
			return new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 1))
	}
}

/**
 * Generates an ordered, complete sequence of date bucket keys spanning from startDate to endDate.
 * Never silently truncates; throws `ERR_BUCKET_RANGE_UNBOUNDED` if the span exceeds `MAX_GENERATED_BUCKETS`.
 */
function generateDateBucketSequence(
	startDate: Date,
	endDate: Date,
	granularity: TDateBucketGranularity = 'month'
): Set<string> {
	const buckets = new Set<string>()
	const endMs = endDate.getTime()
	if (startDate.getTime() > endMs) return buckets

	let cur = getBucketStartDate(startDate, granularity)
	let count = 0

	while (cur.getTime() <= endMs) {
		if (count >= MAX_GENERATED_BUCKETS) {
			throw new Error(
				`[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Date bucket span (${startDate.toISOString()}..${endDate.toISOString()}, granularity '${granularity}') exceeds maximum generated bucket safety limit (${MAX_GENERATED_BUCKETS}). Supply knownBuckets or use coarser granularity.`
			)
		}
		const b = computeDateBucket(cur, granularity)
		if (b) buckets.add(b)
		count++
		cur = advanceBucketStartDate(cur, granularity)
	}
	return buckets
}

function emitSteppedIndexRange(startIdx: number, endIdx: number, baseMin: number, step: number): Set<string> {
	const matching = new Set<string>()
	if (endIdx < startIdx) return matching
	if (endIdx - startIdx + 1 > MAX_GENERATED_BUCKETS) {
		throw new Error(
			`[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Stepped bucket span (${endIdx - startIdx + 1} buckets) exceeds maximum generated bucket safety limit (${MAX_GENERATED_BUCKETS}). Supply knownBuckets or narrow domain bounds.`
		)
	}
	for (let idx = startIdx; idx <= endIdx; idx++) {
		const lower = baseMin + idx * step
		matching.add(`${lower}-${lower + step - 1}`)
	}
	return matching
}

/**
 * Resolves the complete set of eligible shadow bucket keys that satisfy a given range comparison query.
 *
 * Sound-or-throw contract:
 * - Never silently truncates open-ended stepped or date queries.
 * - When `knownBuckets` is omitted for open-ended queries (`>`, `>=`, `<`, `<=`, `!=`, `nin`),
 *   requires explicit domain bounds (`min`/`floor` and/or `max`/`ceiling` for stepped; `minDate`/`maxDate` for date)
 *   and throws `ERR_BUCKET_RANGE_UNBOUNDED` if the required bound is absent.
 *
 * @param operator - Range operator: '>', '>=', '<', '<=', 'between', '==', '!=', 'in', 'nin'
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

	// ── 1. Tier / Threshold bucketing without knownBuckets (always finite) ──
	if (config.type === 'tier' || (config as any).type === 'threshold') {
		const rawTier = config as ITierRangeBucketConfig
		const thresholds = Array.isArray(rawTier.thresholds) ? [...rawTier.thresholds].sort((a, b) => a - b) : []
		if (thresholds.length === 0) return matching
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

	if (op === EDataFilterOperator.In || op === 'in') {
		if (Array.isArray(targetValue) || targetValue instanceof Set) {
			const items = Array.isArray(targetValue) ? targetValue : Array.from(targetValue)
			for (const item of items) {
				const b = computeRangeBucketUnchecked(item, config)
				if (b) matching.add(b)
			}
			return matching
		}
		const singleBucket = computeRangeBucketUnchecked(targetValue, config)
		if (singleBucket) matching.add(singleBucket)
		return matching
	}

	const isGt = op === EDataFilterOperator.GreaterThan || op === 'gt'
	const isGte = op === EDataFilterOperator.GreaterThanOrEqual || op === 'gte'
	const isLt = op === EDataFilterOperator.LessThan || op === 'lt'
	const isLte = op === EDataFilterOperator.LessThanOrEqual || op === 'lte'
	const isBetween = op === EDataFilterOperator.Between || op === 'between'
	const isNeq = isNotEqualOrNotInOp(op)

	// ── 3. Stepped numeric bucketing without knownBuckets ──
	if (config.type === 'stepped') {
		const step = config.step
		if (!step || step <= 0) return matching

		const rawLower = config.min ?? (config as any).floor
		const rawUpper = config.max ?? (config as any).ceiling
		const hasLower = typeof rawLower === 'number' && Number.isFinite(rawLower)
		const hasUpper = typeof rawUpper === 'number' && Number.isFinite(rawUpper)
		const baseMin = hasLower ? rawLower! : 0

		const resolveSteppedGreater = (num: number): Set<string> => {
			if (!hasUpper) {
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Cannot resolve open-ended stepped range "${operator} ${num}" without knownBuckets or max/ceiling bound.`
				)
			}
			const rawStart = Math.floor((num - baseMin) / step)
			const startIdx = hasLower ? Math.max(Math.floor((rawLower! - baseMin) / step), rawStart) : rawStart
			const maxIdx = Math.floor((rawUpper! - baseMin) / step)
			return emitSteppedIndexRange(startIdx, maxIdx, baseMin, step)
		}

		const resolveSteppedLess = (num: number): Set<string> => {
			if (!hasLower) {
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Cannot resolve open-ended stepped range "${operator} ${num}" without knownBuckets or min/floor bound.`
				)
			}
			const minIdx = Math.floor((rawLower! - baseMin) / step)
			const rawEnd = Math.floor((num - baseMin) / step)
			const endIdx = hasUpper ? Math.min(Math.floor((rawUpper! - baseMin) / step), rawEnd) : rawEnd
			return emitSteppedIndexRange(minIdx, endIdx, baseMin, step)
		}

		if (isBetween) {
			const { min: v1, max: v2 } = extractBetweenBounds(targetValue, false)
			if (v1 !== null && v2 !== null) {
				const min = Math.min(v1, v2)
				const max = Math.max(v1, v2)
				const startIdx = Math.floor((min - baseMin) / step)
				const endIdx = Math.floor((max - baseMin) / step)
				return emitSteppedIndexRange(startIdx, endIdx, baseMin, step)
			}
			if (v1 !== null) return resolveSteppedGreater(v1)
			if (v2 !== null) return resolveSteppedLess(v2)
			throw new Error(
				'[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Cannot resolve stepped "between" query without valid bounds or knownBuckets.'
			)
		}

		if (isNeq) {
			if (!hasLower || !hasUpper) {
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Cannot enumerate all stepped buckets for "${operator}" without knownBuckets or both min/floor and max/ceiling bounds.`
				)
			}
			const minIdx = Math.floor((rawLower! - baseMin) / step)
			const maxIdx = Math.floor((rawUpper! - baseMin) / step)
			return emitSteppedIndexRange(minIdx, maxIdx, baseMin, step)
		}

		const num = parseNumericValue(targetValue)
		if (num !== null) {
			if (isGt || isGte) return resolveSteppedGreater(num)
			if (isLt || isLte) return resolveSteppedLess(num)
		}

		throw new Error(
			`[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Cannot resolve stepped bucket range for operator "${operator}" with invalid or unbounded target without knownBuckets.`
		)
	}

	// ── 4. Date bucketing without knownBuckets ──
	if (config.type === 'date') {
		const granularity = config.granularity ?? 'month'
		const minDate = config.minDate !== undefined ? parseDateValue(config.minDate) : null
		const maxDate = config.maxDate !== undefined ? parseDateValue(config.maxDate) : null

		const resolveDateGreater = (d: Date): Set<string> => {
			if (!maxDate) {
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Cannot resolve open-ended date range "${operator}" without knownBuckets or maxDate bound.`
				)
			}
			const start = minDate && d.getTime() < minDate.getTime() ? minDate : d
			return generateDateBucketSequence(start, maxDate, granularity)
		}

		const resolveDateLess = (d: Date): Set<string> => {
			if (!minDate) {
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Cannot resolve open-ended date range "${operator}" without knownBuckets or minDate bound.`
				)
			}
			const end = maxDate && d.getTime() > maxDate.getTime() ? maxDate : d
			return generateDateBucketSequence(minDate, end, granularity)
		}

		if (isBetween) {
			const { min: t1, max: t2 } = extractBetweenBounds(targetValue, true)
			if (t1 !== null && t2 !== null) {
				const start = new Date(Math.min(t1, t2))
				const end = new Date(Math.max(t1, t2))
				return generateDateBucketSequence(start, end, granularity)
			}
			if (t1 !== null) return resolveDateGreater(new Date(t1))
			if (t2 !== null) return resolveDateLess(new Date(t2))
			throw new Error(
				'[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Cannot resolve date "between" query without valid date bounds or knownBuckets.'
			)
		}

		if (isNeq) {
			if (!minDate || !maxDate) {
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Cannot enumerate all date buckets for "${operator}" without knownBuckets or both minDate and maxDate bounds.`
				)
			}
			return generateDateBucketSequence(minDate, maxDate, granularity)
		}

		const d = parseDateValue(targetValue)
		if (d) {
			if (isGt || isGte) return resolveDateGreater(d)
			if (isLt || isLte) return resolveDateLess(d)
		}

		throw new Error(
			`[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Cannot resolve date bucket range for operator "${operator}" with invalid or unbounded target without knownBuckets.`
		)
	}

	return matching
}

/**
 * Resolves all candidate shadow bucket keys for a filter operator and target value.
 * Validates the range bucket configuration via `validateRangeBucketConfig` (enforcing
 * `ERR_RANGE_BUCKET_SENSITIVE_FIELD` and `ERR_BUCKET_STEP_TOO_NARROW`) and enforces the
 * sound-or-throw range contract (`ERR_BUCKET_RANGE_UNBOUNDED`).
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
