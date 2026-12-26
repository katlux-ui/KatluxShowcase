import { EDataFilterOperator } from '../types'
import { parseNumericValue } from '../utils/numericParsing'
import type {
	TRangeBucketConfig,
	TDateBucketGranularity,
	TRangeBucketSensitivity,
	TBucketOccupancyAction,
	IBucketOccupancyViolation,
	IBucketOccupancyCheckResult,
	IRangeBucketFieldPolicyRule,
	IRangeBucketPolicyOverride,
	IRangeBucketValidationOptions,
	ISteppedRangeBucketConfig,
	ITierRangeBucketConfig
} from '../types/encryption/search'

export { parseNumericValue }
export type { IRangeBucketValidationOptions }

/**
 * Valid explicit sensitivity classifications for range-bucketed fields.
 * `'standard'` explicitly opts a non-sensitive field into universal safe floors;
 * all other classes require `allowSensitiveBucket: true` and enforce stricter per-class floors.
 */
export const RANGE_BUCKET_SENSITIVITY_CLASSES: readonly TRangeBucketSensitivity[] = [
	'standard',
	'financial',
	'identifier',
	'creditScore',
	'age',
	'sensitiveDate'
]

const KNOWN_SENSITIVITY_CLASSES: ReadonlySet<string> = new Set(RANGE_BUCKET_SENSITIVITY_CLASSES)

/**
 * Default fail-closed classification requirement: every range-bucketed field must declare
 * an explicit `sensitivity` (`'standard'` or a sensitive class) via `config.sensitivity`,
 * `options.sensitivity`, or `rangeBucketPolicy.fieldPolicies` unless `requireClassification: false`
 * is passed as a documented migration opt-out.
 */
export const DEFAULT_REQUIRE_CLASSIFICATION = true

/**
 * Default minimum numeric bucket width enforced universally across all range-bucketed fields
 * to prevent micro-bucketing (which approaches 1:1 deterministic equality leakage / exact value recovery).
 */
export const DEFAULT_MIN_BUCKET_STEP = 100

/**
 * Default maximum number of discrete buckets allowed across a bounded numeric domain
 * (`[min/floor, max/ceiling]` or tier count) to prevent narrow domain-relative micro-bucketing
 * regardless of field naming or locale.
 */
export const DEFAULT_MAX_BUCKET_COUNT = 200

/**
 * Universal safe default date granularities permitted across ALL date range-bucketed fields.
 * Fine granularities (`'week'`, `'day'`) — especially day-precision exact-value buckets —
 * are rejected by default unless `allowNarrowGranularity: true` is explicitly opted in on that field.
 */
export const DEFAULT_ALLOWED_DATE_GRANULARITIES: readonly TDateBucketGranularity[] = [
	'year',
	'quarter',
	'month'
]

const KNOWN_DATE_GRANULARITIES: ReadonlySet<TDateBucketGranularity> = new Set([
	'year',
	'quarter',
	'month',
	'week',
	'day'
])

/**
 * Safety upper bound on generated candidate buckets for unbounded/huge ranges so
 * malformed extreme bounds fail loudly with `ERR_BUCKET_RANGE_UNBOUNDED` instead of OOMing.
 */
const MAX_GENERATED_BUCKETS = 100_000

/**
 * High-sensitivity personal and demographic fields where deterministic shadow-bucket
 * range indexes are prohibited by default (`ERR_RANGE_BUCKET_SENSITIVE_FIELD`) unless
 * `allowSensitiveBucket: true` is explicitly configured and per-class floors are respected.
 *
 * NOTE: Field-name matching is defense-in-depth only. Universal width/granularity defaults
 * (`DEFAULT_MIN_BUCKET_STEP`, `DEFAULT_MAX_BUCKET_COUNT`, `DEFAULT_ALLOWED_DATE_GRANULARITIES`)
 * and schema-driven `sensitivity` / `rangeBucketPolicy` apply across ALL fields regardless of
 * naming or language.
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
	'dob',
	'birthday'
]

export interface ISensitiveFieldPolicyRule {
	readonly classification: 'financial' | 'identifier' | 'creditScore' | 'age' | 'sensitiveDate'
	readonly minStep?: number
	readonly maxBucketCount?: number
	readonly allowedGranularities?: readonly TDateBucketGranularity[]
}

/**
 * Per-class and universal range bucket security policy (`rangeBucketPolicy`).
 *
 * - Explicit classification (`requireClassification: true` by default): every range-bucketed field
 *   must declare `sensitivity: 'standard'` (conscious choice for non-sensitive data) or a sensitive
 *   class via `config.sensitivity`, `options.sensitivity`, or `rangeBucketPolicy.fieldPolicies`;
 *   unclassified fields fail closed with `ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD` regardless of language.
 * - Universal defaults (`defaultMinStep`, `defaultMaxBucketCount`, `defaultAllowedDateGranularities`)
 *   apply to ALL range-bucketed fields regardless of field name or locale.
 * - Sensitive fields (matched via explicit schema `sensitivity` / `fieldPolicies`, or defense-in-depth
 *   token-aware field matching) throw `ERR_RANGE_BUCKET_SENSITIVE_FIELD` by default unless
 *   `allowSensitiveBucket: true` is explicitly set.
 * - Even with `allowSensitiveBucket: true`, each class enforces its floor (cannot be weakened by `minStep`)
 *   unless `allowNarrowStep: true` / `allowNarrowGranularity: true` is explicitly passed on that field.
 */
export const RANGE_BUCKET_POLICY = {
	requireClassification: DEFAULT_REQUIRE_CLASSIFICATION,
	defaultMinStep: DEFAULT_MIN_BUCKET_STEP,
	defaultMaxBucketCount: DEFAULT_MAX_BUCKET_COUNT,
	defaultAllowedDateGranularities: DEFAULT_ALLOWED_DATE_GRANULARITIES,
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
			fields: new Set(['birthdate', 'dateofbirth', 'dob', 'birthday']),
			allowedGranularities: ['year', 'quarter'] as readonly TDateBucketGranularity[]
		}
	}
} as const

/** Alias for `RANGE_BUCKET_POLICY`. */
export const rangeBucketPolicy = RANGE_BUCKET_POLICY

interface IResolvedFieldPolicy {
	readonly classification?: 'financial' | 'identifier' | 'creditScore' | 'age' | 'sensitiveDate'
	readonly requiresSensitiveOptIn: boolean
	readonly minStep?: number
	readonly maxBucketCount?: number
	readonly allowedGranularities?: readonly TDateBucketGranularity[]
}

interface IExplicitPolicyResolution {
	readonly policy: IResolvedFieldPolicy | null
	readonly hasExplicitClassification: boolean
	readonly invalidSensitivity?: unknown
}

function normalizeFieldSegment(fieldName?: string): string | undefined {
	if (!fieldName || typeof fieldName !== 'string') return undefined
	const leaf = fieldName.split('.').pop() ?? fieldName
	return leaf.trim().toLowerCase().replace(/[_-]/g, '')
}

function extractFieldTokenCandidates(fieldName?: string): Set<string> {
	const candidates = new Set<string>()
	if (!fieldName || typeof fieldName !== 'string') return candidates
	const leaf = (fieldName.split('.').pop() ?? fieldName).trim()
	if (!leaf) return candidates

	const normalized = normalizeFieldSegment(leaf)
	if (normalized) candidates.add(normalized)

	const spaced = leaf
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
	const tokens = spaced
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter(Boolean)

	for (let i = 0; i < tokens.length; i++) {
		candidates.add(tokens[i])
		if (i + 1 < tokens.length) {
			candidates.add(tokens[i] + tokens[i + 1])
		}
		if (i + 2 < tokens.length) {
			candidates.add(tokens[i] + tokens[i + 1] + tokens[i + 2])
		}
	}
	return candidates
}

function getBuiltInClassPolicy(
	sensitivity?: TRangeBucketSensitivity
): IResolvedFieldPolicy | null {
	if (!sensitivity || sensitivity === 'standard') return null
	const { classes } = RANGE_BUCKET_POLICY
	switch (sensitivity) {
		case 'financial':
			return { classification: 'financial', requiresSensitiveOptIn: true, minStep: classes.financial.minStep }
		case 'identifier':
			return { classification: 'identifier', requiresSensitiveOptIn: true, minStep: classes.identifier.minStep }
		case 'creditScore':
			return { classification: 'creditScore', requiresSensitiveOptIn: true, minStep: classes.creditScore.minStep }
		case 'age':
			return { classification: 'age', requiresSensitiveOptIn: true, minStep: classes.age.minStep }
		case 'sensitiveDate':
			return {
				classification: 'sensitiveDate',
				requiresSensitiveOptIn: true,
				allowedGranularities: classes.sensitiveDate.allowedGranularities
			}
		default:
			return null
	}
}

function getHeuristicSensitiveFieldPolicy(fieldName?: string): IResolvedFieldPolicy | null {
	const candidates = extractFieldTokenCandidates(fieldName)
	if (candidates.size === 0) return null
	const { classes } = RANGE_BUCKET_POLICY
	for (const token of candidates) {
		if (classes.financial.fields.has(token)) {
			return getBuiltInClassPolicy('financial')
		}
		if (classes.identifier.fields.has(token)) {
			return getBuiltInClassPolicy('identifier')
		}
		if (classes.creditScore.fields.has(token)) {
			return getBuiltInClassPolicy('creditScore')
		}
		if (classes.age.fields.has(token)) {
			return getBuiltInClassPolicy('age')
		}
		if (classes.sensitiveDate.fields.has(token)) {
			return getBuiltInClassPolicy('sensitiveDate')
		}
	}
	return null
}

function lookupPolicyEntry(
	fieldPolicies: Record<string, TRangeBucketSensitivity | IRangeBucketFieldPolicyRule> | undefined,
	fieldName?: string
): TRangeBucketSensitivity | IRangeBucketFieldPolicyRule | undefined {
	if (!fieldPolicies || typeof fieldPolicies !== 'object' || !fieldName) return undefined
	if (Object.prototype.hasOwnProperty.call(fieldPolicies, fieldName)) {
		return fieldPolicies[fieldName]
	}
	const leaf = fieldName.split('.').pop()
	if (leaf && Object.prototype.hasOwnProperty.call(fieldPolicies, leaf)) {
		return fieldPolicies[leaf]
	}
	const normalized = normalizeFieldSegment(fieldName)
	if (normalized) {
		for (const key of Object.keys(fieldPolicies)) {
			if (normalizeFieldSegment(key) === normalized) {
				return fieldPolicies[key]
			}
		}
	}
	return undefined
}

function intersectGranularities(
	base: readonly TDateBucketGranularity[],
	restriction?: readonly TDateBucketGranularity[]
): readonly TDateBucketGranularity[] {
	if (!Array.isArray(restriction) || restriction.length === 0) return base
	const restrictionSet = new Set(restriction)
	return base.filter(g => restrictionSet.has(g))
}

function mergeResolvedPolicies(
	a: IResolvedFieldPolicy | null,
	b: IResolvedFieldPolicy | null
): IResolvedFieldPolicy | null {
	if (!a) return b
	if (!b) return a

	const minStep =
		a.minStep !== undefined && b.minStep !== undefined
			? Math.max(a.minStep, b.minStep)
			: (a.minStep ?? b.minStep)
	const maxBucketCount =
		a.maxBucketCount !== undefined && b.maxBucketCount !== undefined
			? Math.min(a.maxBucketCount, b.maxBucketCount)
			: (a.maxBucketCount ?? b.maxBucketCount)
	const allowedGranularities =
		a.allowedGranularities && b.allowedGranularities
			? intersectGranularities(a.allowedGranularities, b.allowedGranularities)
			: (a.allowedGranularities ?? b.allowedGranularities)

	return {
		classification: a.classification ?? b.classification,
		requiresSensitiveOptIn: a.requiresSensitiveOptIn || b.requiresSensitiveOptIn,
		minStep,
		maxBucketCount,
		allowedGranularities
	}
}

function isKnownSensitivity(value: unknown): value is TRangeBucketSensitivity {
	return typeof value === 'string' && KNOWN_SENSITIVITY_CLASSES.has(value)
}

function resolveExplicitFieldPolicy(
	config: TRangeBucketConfig,
	fieldName?: string,
	options?: IRangeBucketValidationOptions
): IExplicitPolicyResolution {
	let resolved: IResolvedFieldPolicy | null = null
	let hasExplicitClassification = false
	let invalidSensitivity: unknown = undefined

	for (const candidate of [config.sensitivity, options?.sensitivity]) {
		if (candidate === undefined) continue
		if (!isKnownSensitivity(candidate)) {
			if (invalidSensitivity === undefined) invalidSensitivity = candidate
			continue
		}
		hasExplicitClassification = true
		resolved = mergeResolvedPolicies(resolved, getBuiltInClassPolicy(candidate))
	}

	const entry = lookupPolicyEntry(options?.policy?.fieldPolicies, fieldName)
	if (entry !== undefined) {
		if (typeof entry === 'string') {
			if (!isKnownSensitivity(entry)) {
				if (invalidSensitivity === undefined) invalidSensitivity = entry
			} else {
				hasExplicitClassification = true
				resolved = mergeResolvedPolicies(resolved, getBuiltInClassPolicy(entry))
			}
		} else if (entry && typeof entry === 'object') {
			let classBase: IResolvedFieldPolicy | null = null
			if (entry.classification !== undefined) {
				if (!isKnownSensitivity(entry.classification)) {
					if (invalidSensitivity === undefined) invalidSensitivity = entry.classification
				} else {
					hasExplicitClassification = true
					classBase = getBuiltInClassPolicy(entry.classification)
				}
			}
			const customRule: IResolvedFieldPolicy = {
				classification: classBase?.classification,
				requiresSensitiveOptIn: Boolean(classBase?.requiresSensitiveOptIn),
				minStep:
					typeof entry.minStep === 'number' && Number.isFinite(entry.minStep) && entry.minStep > 0
						? (classBase?.minStep !== undefined ? Math.max(classBase.minStep, entry.minStep) : entry.minStep)
						: classBase?.minStep,
				maxBucketCount:
					typeof entry.maxBucketCount === 'number' && Number.isFinite(entry.maxBucketCount) && entry.maxBucketCount >= 1
						? Math.floor(entry.maxBucketCount)
						: classBase?.maxBucketCount,
				allowedGranularities:
					Array.isArray(entry.allowedGranularities) && entry.allowedGranularities.length > 0
						? (classBase?.allowedGranularities
							? intersectGranularities(classBase.allowedGranularities, entry.allowedGranularities)
							: entry.allowedGranularities)
						: classBase?.allowedGranularities
			}
			resolved = mergeResolvedPolicies(resolved, customRule)
		}
	}

	return {
		policy: resolved,
		hasExplicitClassification,
		invalidSensitivity
	}
}

function resolveNumericValidationParams(
	config: ISteppedRangeBucketConfig | ITierRangeBucketConfig,
	policy: IResolvedFieldPolicy | null,
	options?: IRangeBucketValidationOptions
): { allowNarrow: boolean; effectiveMinStep: number; effectiveMaxBucketCount: number; classFloor?: number } {
	const allowNarrow = Boolean(config.allowNarrowStep || options?.allowNarrowStep)
	const configuredMin = config.minStep ?? config.minBucketWidth ?? options?.minStep ?? options?.minBucketWidth
	const hasConfiguredMin = typeof configuredMin === 'number' && Number.isFinite(configuredMin) && configuredMin > 0

	const policyDefaultMin = options?.policy?.defaultMinStep
	const universalMinFloor =
		typeof policyDefaultMin === 'number' && Number.isFinite(policyDefaultMin) && policyDefaultMin > 0
			? Math.max(DEFAULT_MIN_BUCKET_STEP, policyDefaultMin)
			: DEFAULT_MIN_BUCKET_STEP

	let effectiveMaxBucketCount = DEFAULT_MAX_BUCKET_COUNT
	for (const candidate of [
		options?.policy?.defaultMaxBucketCount,
		policy?.maxBucketCount,
		config.maxBucketCount,
		options?.maxBucketCount
	]) {
		if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 1) {
			effectiveMaxBucketCount = Math.min(effectiveMaxBucketCount, Math.floor(candidate))
		}
	}

	if (policy?.minStep !== undefined) {
		const requestedMin = hasConfiguredMin ? configuredMin! : policy.minStep
		return {
			allowNarrow,
			effectiveMinStep: Math.max(policy.minStep, requestedMin),
			effectiveMaxBucketCount,
			classFloor: policy.minStep
		}
	}

	// Universal safe default: minStep / minBucketWidth can only tighten (raise) the floor,
	// never weaken it below DEFAULT_MIN_BUCKET_STEP without explicit allowNarrowStep: true.
	const requestedMin = hasConfiguredMin ? configuredMin! : universalMinFloor
	return {
		allowNarrow,
		effectiveMinStep: Math.max(universalMinFloor, requestedMin),
		effectiveMaxBucketCount
	}
}

/**
 * Resolves the effective numeric bucket count cap and `allowNarrowStep` opt-in
 * for a stepped range bucket configuration using the same policy cascade as
 * `validateRangeBucketConfig`.
 */
export function resolveSteppedBucketCapParams(
	config: ISteppedRangeBucketConfig,
	fieldName?: string,
	options?: IRangeBucketValidationOptions
): { allowNarrow: boolean; effectiveMaxBucketCount: number } {
	const explicit = resolveExplicitFieldPolicy(config, fieldName, options)
	const heuristicPolicy = getHeuristicSensitiveFieldPolicy(fieldName)
	const policy = mergeResolvedPolicies(explicit.policy, heuristicPolicy)
	const { allowNarrow, effectiveMaxBucketCount } = resolveNumericValidationParams(config, policy, options)
	return { allowNarrow, effectiveMaxBucketCount }
}

function getSteppedConfigBounds(config: ISteppedRangeBucketConfig): { lower?: number; upper?: number } {
	const lower =
		typeof config.min === 'number' && Number.isFinite(config.min)
			? config.min
			: (typeof config.floor === 'number' && Number.isFinite(config.floor) ? config.floor : undefined)
	const upper =
		typeof config.max === 'number' && Number.isFinite(config.max)
			? config.max
			: (typeof config.ceiling === 'number' && Number.isFinite(config.ceiling) ? config.ceiling : undefined)
	return { lower, upper }
}

/**
 * Enforces the effective maximum bucket count cap across an observed set of stepped bucket keys
 * (covering both distinct bucket count and observed domain span, incorporating any configured
 * finite `min`/`floor` or `max`/`ceiling` bounds).
 *
 * Throws `ERR_BUCKET_STEP_TOO_NARROW` when exceeded unless `allowNarrowStep: true` is set
 * (which logs a warning once and allows proceeding).
 */
export function validateObservedSteppedBuckets(
	config: ISteppedRangeBucketConfig,
	buckets: Iterable<string>,
	fieldName?: string,
	options?: IRangeBucketValidationOptions,
	alreadyWarned: boolean = false
): { warned: boolean } {
	const { allowNarrow, effectiveMaxBucketCount } = resolveSteppedBucketCapParams(config, fieldName, options)
	const { lower: cfgLower, upper: cfgUpper } = getSteppedConfigBounds(config)
	const fieldLabel = fieldName ? ` on field "${fieldName}"` : ''

	const seen = new Set<string>()
	let minLower: number | undefined = cfgLower
	let maxLower: number | undefined = cfgUpper

	for (const b of buckets) {
		seen.add(b)
		const parsed = getSteppedBucketRange(b, config.step)
		if (parsed !== null) {
			minLower = minLower === undefined ? parsed.min : Math.min(minLower, parsed.min)
			maxLower = maxLower === undefined ? parsed.min : Math.max(maxLower, parsed.min)
		}
	}

	if (seen.size === 0) {
		return { warned: alreadyWarned }
	}

	let observedSpanBuckets = seen.size
	if (minLower !== undefined && maxLower !== undefined && maxLower >= minLower && config.step > 0) {
		observedSpanBuckets = Math.floor((maxLower - minLower) / config.step) + 1
	}

	const effectiveObservedCount = Math.max(seen.size, observedSpanBuckets)
	if (effectiveObservedCount > effectiveMaxBucketCount) {
		const minRecommendedStep =
			minLower !== undefined && maxLower !== undefined && maxLower > minLower
				? Math.ceil((maxLower - minLower) / effectiveMaxBucketCount)
				: undefined
		if (!allowNarrow) {
			const domainDetail =
				minLower !== undefined && maxLower !== undefined && maxLower > minLower
					? ` across observed domain [${minLower}, ${maxLower}]`
					: ''
			const stepHint =
				minRecommendedStep !== undefined
					? ` Increase step to >= ${minRecommendedStep}, configure explicit domain bounds, or pass allowNarrowStep: true.`
					: ' Increase step, configure explicit domain bounds, or pass allowNarrowStep: true.'
			throw new Error(
				`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Stepped bucket width ${config.step}${fieldLabel} produced ${effectiveObservedCount} buckets${domainDetail} (exceeds safe maximum ${effectiveMaxBucketCount}).${stepHint}`
			)
		}
		if (!alreadyWarned) {
			console.warn(
				`[EncryptionProvider] High-density observed stepped buckets (${config.step} -> ${effectiveObservedCount} buckets > ${effectiveMaxBucketCount})${fieldLabel} enabled via allowNarrowStep. Deterministic shadow buckets leak ordering and frequency distributions.`
			)
			return { warned: true }
		}
	}

	return { warned: alreadyWarned }
}

/**
 * Default action when index-time shadow bucket occupancy falls below `minBucketOccupancy`.
 */
export const DEFAULT_BUCKET_OCCUPANCY_ACTION: TBucketOccupancyAction = 'warn'

const MAX_OCCUPANCY_VIOLATION_SUMMARY_ITEMS = 5

function validateMinBucketOccupancyValue(value: unknown, contextLabel: string): number | undefined {
	if (value === undefined) return undefined
	if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value) || value < 1) {
		throw new Error(
			`[EncryptionProvider] ERR_BUCKET_OCCUPANCY_INVALID_CONFIG: Invalid minBucketOccupancy (${String(value)})${contextLabel}. Must be a finite integer >= 1.`
		)
	}
	return value
}

function validateBucketOccupancyActionValue(value: unknown, contextLabel: string): TBucketOccupancyAction | undefined {
	if (value === undefined) return undefined
	if (value !== 'warn' && value !== 'throw') {
		throw new Error(
			`[EncryptionProvider] ERR_BUCKET_OCCUPANCY_INVALID_CONFIG: Invalid minBucketOccupancyAction ("${String(value)}")${contextLabel}. Must be 'warn' or 'throw'.`
		)
	}
	return value
}

/**
 * Validates `rangeBucketPolicy` configuration values (including `minBucketOccupancy`,
 * `minBucketOccupancyAction`, and per-field `fieldPolicies` occupancy rules).
 */
export function validateRangeBucketPolicy(policy?: IRangeBucketPolicyOverride): void {
	if (!policy || typeof policy !== 'object') return
	validateMinBucketOccupancyValue(policy.minBucketOccupancy, '')
	validateBucketOccupancyActionValue(policy.minBucketOccupancyAction, '')
	if (policy.fieldPolicies && typeof policy.fieldPolicies === 'object') {
		for (const [field, entry] of Object.entries(policy.fieldPolicies)) {
			if (entry && typeof entry === 'object') {
				const fieldLabel = ` on field "${field}"`
				validateMinBucketOccupancyValue(entry.minBucketOccupancy, fieldLabel)
				validateBucketOccupancyActionValue(entry.minBucketOccupancyAction, fieldLabel)
			}
		}
	}
}

/**
 * Resolves the effective index-time k-anonymity occupancy threshold and action for a field.
 */
export function resolveBucketOccupancyPolicy(
	fieldName?: string,
	policy?: IRangeBucketPolicyOverride
): { minBucketOccupancy?: number; action: TBucketOccupancyAction } {
	const fieldLabel = fieldName ? ` on field "${fieldName}"` : ''
	const entry = lookupPolicyEntry(policy?.fieldPolicies, fieldName)
	const fieldMin = entry && typeof entry === 'object'
		? validateMinBucketOccupancyValue(entry.minBucketOccupancy, fieldLabel)
		: undefined
	const policyMin = validateMinBucketOccupancyValue(policy?.minBucketOccupancy, '')
	const fieldAction = entry && typeof entry === 'object'
		? validateBucketOccupancyActionValue(entry.minBucketOccupancyAction, fieldLabel)
		: undefined
	const policyAction = validateBucketOccupancyActionValue(policy?.minBucketOccupancyAction, '')

	return {
		minBucketOccupancy: fieldMin ?? policyMin,
		action: fieldAction ?? policyAction ?? DEFAULT_BUCKET_OCCUPANCY_ACTION
	}
}

function formatBucketOccupancySummary(violations: readonly IBucketOccupancyViolation[]): string {
	let lowest = Infinity
	const fieldSet = new Set<string>()
	for (let i = 0; i < violations.length; i++) {
		const v = violations[i]
		if (v.occupancy < lowest) lowest = v.occupancy
		fieldSet.add(v.field)
	}
	const sampleCount = Math.min(violations.length, MAX_OCCUPANCY_VIOLATION_SUMMARY_ITEMS)
	const sampleParts: string[] = new Array(sampleCount)
	for (let i = 0; i < sampleCount; i++) {
		const v = violations[i]
		sampleParts[i] = `${v.field}:${v.bucket} (${v.occupancy}/${v.minBucketOccupancy})`
	}
	const overflow = violations.length > sampleCount ? ` (+${violations.length - sampleCount} more)` : ''
	const fieldsSummary = Array.from(fieldSet).join(', ')
	return `${violations.length} bucket(s) across [${fieldsSummary}] below minimum occupancy (lowest: ${lowest}): ${sampleParts.join(', ')}${overflow}`
}

/**
 * Evaluates index-time k-anonymity (minimum bucket occupancy) across populated shadow buckets.
 * Runs in O(F + B) time using bucket set sizes (independent of row count) with deterministic ordering.
 */
export function evaluateBucketOccupancy(
	bucketToRows: ReadonlyMap<string, ReadonlyMap<string, { readonly size: number }>>,
	policy?: IRangeBucketPolicyOverride
): IBucketOccupancyCheckResult {
	validateRangeBucketPolicy(policy)

	const defaultMin = validateMinBucketOccupancyValue(policy?.minBucketOccupancy, '')
	const defaultAction = validateBucketOccupancyActionValue(policy?.minBucketOccupancyAction, '') ?? DEFAULT_BUCKET_OCCUPANCY_ACTION

	if (!bucketToRows || bucketToRows.size === 0) {
		return {
			valid: true,
			minBucketOccupancy: defaultMin,
			action: defaultAction,
			totalBucketsChecked: 0,
			violations: []
		}
	}

	const fields = Array.from(bucketToRows.keys()).sort()
	let totalBucketsChecked = 0
	const violations: IBucketOccupancyViolation[] = []
	const warnViolations: IBucketOccupancyViolation[] = []
	const throwViolations: IBucketOccupancyViolation[] = []

	for (let f = 0; f < fields.length; f++) {
		const field = fields[f]
		const { minBucketOccupancy, action } = resolveBucketOccupancyPolicy(field, policy)
		if (minBucketOccupancy === undefined) continue

		const bucketMap = bucketToRows.get(field)
		if (!bucketMap || bucketMap.size === 0) continue

		const fieldViolating: Array<{ bucket: string; occupancy: number }> = []
		for (const [bucket, rows] of bucketMap.entries()) {
			const occupancy = rows.size
			if (occupancy <= 0) continue
			totalBucketsChecked++
			if (occupancy < minBucketOccupancy) {
				fieldViolating.push({ bucket, occupancy })
			}
		}

		if (fieldViolating.length > 0) {
			fieldViolating.sort((a, b) => (a.bucket < b.bucket ? -1 : (a.bucket > b.bucket ? 1 : 0)))
			for (let i = 0; i < fieldViolating.length; i++) {
				const item = fieldViolating[i]
				const violation: IBucketOccupancyViolation = {
					field,
					bucket: item.bucket,
					occupancy: item.occupancy,
					minBucketOccupancy
				}
				violations.push(violation)
				if (action === 'throw') {
					throwViolations.push(violation)
				} else {
					warnViolations.push(violation)
				}
			}
		}
	}

	if (warnViolations.length > 0) {
		console.warn(
			`[EncryptionProvider] Shadow bucket occupancy below k-anonymity threshold: ${formatBucketOccupancySummary(warnViolations)}. Under-occupied buckets can isolate individual rows and leak value distributions. Increase bucket step, coarsen date granularity, or adjust rangeBucketPolicy.minBucketOccupancy.`
		)
	}

	if (throwViolations.length > 0) {
		throw new Error(
			`[EncryptionProvider] ERR_BUCKET_OCCUPANCY_TOO_LOW: Shadow bucket occupancy below k-anonymity threshold: ${formatBucketOccupancySummary(throwViolations)}. Under-occupied buckets can isolate individual rows and leak value distributions. Increase bucket step, coarsen date granularity, or adjust rangeBucketPolicy.minBucketOccupancy.`
		)
	}

	return {
		valid: violations.length === 0,
		minBucketOccupancy: defaultMin,
		action: defaultAction,
		totalBucketsChecked,
		violations
	}
}

function _validateRangeBucketConfigInternal(
	config: TRangeBucketConfig,
	fieldName?: string,
	options?: IRangeBucketValidationOptions
): { warned: boolean } {
	if (!config || typeof config !== 'object') return { warned: false }
	validateRangeBucketPolicy(options?.policy)

	const fieldLabel = fieldName ? ` on field "${fieldName}"` : ''
	const explicit = resolveExplicitFieldPolicy(config, fieldName, options)
	if (explicit.invalidSensitivity !== undefined) {
		throw new Error(
			`[EncryptionProvider] ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD: Invalid range bucket sensitivity classification "${String(explicit.invalidSensitivity)}"${fieldLabel}. Must be one of: ${RANGE_BUCKET_SENSITIVITY_CLASSES.map(c => `'${c}'`).join(', ')}.`
		)
	}

	// Defense-in-depth escalation ONLY (never satisfies explicit classification on its own).
	const heuristicPolicy = getHeuristicSensitiveFieldPolicy(fieldName)
	const policy = mergeResolvedPolicies(explicit.policy, heuristicPolicy)

	if (policy?.requiresSensitiveOptIn) {
		const allowSensitive = Boolean(config.allowSensitiveBucket || options?.allowSensitiveBucket)
		if (!allowSensitive) {
			throw new Error(
				`[EncryptionProvider] ERR_RANGE_BUCKET_SENSITIVE_FIELD: Range bucketing${fieldLabel} (${policy.classification}) is prohibited by default due to distribution-profiling and order-inference leakage. Keep "${fieldName ?? 'field'}" unindexed (AES-256-GCM) or explicitly opt in with allowSensitiveBucket: true.`
			)
		}
	}

	const requireClassification =
		options?.requireClassification ??
		options?.policy?.requireClassification ??
		RANGE_BUCKET_POLICY.requireClassification

	if (!explicit.hasExplicitClassification) {
		if (requireClassification) {
			throw new Error(
				`[EncryptionProvider] ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD: Range bucketing${fieldLabel} requires an explicit sensitivity classification (e.g. sensitivity: 'standard' for non-sensitive fields, or 'financial' | 'identifier' | 'creditScore' | 'age' | 'sensitiveDate' for sensitive fields) via config.sensitivity, options.sensitivity, or rangeBucketPolicy.fieldPolicies. Unclassified fields fail closed regardless of field naming or language to prevent near-exact leakage on identifiers or PII. For temporary legacy migration only, pass rangeBucketPolicy: { requireClassification: false } (or requireClassification: false).`
			)
		}
		console.warn(
			`[EncryptionProvider] Unclassified range-bucketed field${fieldLabel} allowed via requireClassification: false (migration opt-out). Declare sensitivity: 'standard' or a sensitive class via config.sensitivity or rangeBucketPolicy.fieldPolicies.`
		)
	}

	if (config.type === 'stepped') {
		const rawStep = config.step
		if (typeof rawStep !== 'number' || !Number.isFinite(rawStep) || rawStep <= 0) {
			throw new Error(
				`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Invalid stepped bucket width (${rawStep})${fieldLabel}. Step must be a finite number greater than 0.`
			)
		}

		const { allowNarrow, effectiveMinStep, effectiveMaxBucketCount, classFloor } = resolveNumericValidationParams(
			config,
			policy,
			options
		)

		let warnedNarrow = false
		if (rawStep < effectiveMinStep) {
			if (!allowNarrow) {
				const floorMsg = classFloor !== undefined
					? `per-class minimum floor ${effectiveMinStep}${policy?.classification ? ` (${policy.classification})` : ''}`
					: `minimum width ${effectiveMinStep}`
				const detail = rawStep <= 1
					? 'Creates 1:1 single-value shadow buckets that leak exact ordering and frequency distributions.'
					: 'Micro-buckets reveal fine-grained value distributions (not zero-leakage).'
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Stepped bucket width ${rawStep}${fieldLabel} is below ${floorMsg}. ${detail} Increase step to >= ${effectiveMinStep} or pass allowNarrowStep: true.`
				)
			}
			console.warn(
				`[EncryptionProvider] Narrow shadow bucket width (${rawStep} < ${effectiveMinStep})${fieldLabel} enabled via allowNarrowStep. Deterministic shadow buckets leak ordering and frequency distributions.`
			)
			warnedNarrow = true
		}

		const { lower, upper } = getSteppedConfigBounds(config)

		if (lower !== undefined && upper !== undefined && upper > lower) {
			const span = upper - lower
			const estimatedBuckets = Math.floor(span / rawStep) + 1
			if (estimatedBuckets > effectiveMaxBucketCount) {
				const minDomainStep = Math.ceil(span / effectiveMaxBucketCount)
				if (!allowNarrow) {
					throw new Error(
						`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Stepped bucket width ${rawStep}${fieldLabel} produces ${estimatedBuckets} buckets across domain [${lower}, ${upper}] (exceeds safe maximum ${effectiveMaxBucketCount}). Increase step to >= ${minDomainStep} or pass allowNarrowStep: true.`
					)
				}
				if (!warnedNarrow) {
					console.warn(
						`[EncryptionProvider] High-density shadow bucket width (${rawStep} -> ${estimatedBuckets} buckets > ${effectiveMaxBucketCount})${fieldLabel} enabled via allowNarrowStep. Deterministic shadow buckets leak ordering and frequency distributions.`
					)
					warnedNarrow = true
				}
			}
		}
		return { warned: warnedNarrow }
	}

	if (config.type === 'tier' || config.type === 'threshold') {
		const tierConfig = config as ITierRangeBucketConfig
		if (Array.isArray(tierConfig.thresholds)) {
			for (let i = 0; i < tierConfig.thresholds.length; i++) {
				const t = tierConfig.thresholds[i]
				if (typeof t !== 'number' || !Number.isFinite(t)) {
					throw new Error(
						`[EncryptionProvider] ERR_BUCKET_INVALID_THRESHOLDS: Tier threshold at index ${i} (${String(t)})${fieldLabel} must be a finite number.`
					)
				}
			}
		}
		const thresholds = Array.isArray(tierConfig.thresholds) ? [...tierConfig.thresholds].sort((a, b) => a - b) : []
		if (thresholds.length < 2) return { warned: false }

		const { allowNarrow, effectiveMinStep, effectiveMaxBucketCount, classFloor } = resolveNumericValidationParams(
			tierConfig,
			policy,
			options
		)

		const uniqueThresholds = Array.from(new Set(thresholds))
		const tierBucketCount = uniqueThresholds.length + 1
		let warnedNarrow = false
		if (tierBucketCount > effectiveMaxBucketCount) {
			if (!allowNarrow) {
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Tier configuration${fieldLabel} produces ${tierBucketCount} buckets (exceeds safe maximum ${effectiveMaxBucketCount}). Reduce thresholds or pass allowNarrowStep: true.`
				)
			}
			console.warn(
				`[EncryptionProvider] High-density tier configuration (${tierBucketCount} buckets > ${effectiveMaxBucketCount})${fieldLabel} enabled via allowNarrowStep. Deterministic shadow buckets leak ordering and frequency distributions.`
			)
			warnedNarrow = true
		}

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
					? `per-class minimum floor ${effectiveMinStep}${policy?.classification ? ` (${policy.classification})` : ''}`
					: `minimum width ${effectiveMinStep}`
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Tier threshold gap ${minGap}${fieldLabel} is below ${floorMsg}. Micro-tiers reveal fine-grained value distributions. Widen thresholds or pass allowNarrowStep: true.`
				)
			}
			if (!warnedNarrow) {
				console.warn(
					`[EncryptionProvider] Narrow tier bucket gap (${minGap} < ${effectiveMinStep})${fieldLabel} enabled via allowNarrowStep. Deterministic shadow buckets leak ordering and frequency distributions.`
				)
				warnedNarrow = true
			}
		}
		return { warned: warnedNarrow }
	}

	if (config.type === 'date') {
		const rawGranularity = config.granularity ?? 'month'
		const granularity: TDateBucketGranularity = KNOWN_DATE_GRANULARITIES.has(rawGranularity)
			? rawGranularity
			: 'month'
		const allowNarrowGranularity = Boolean(config.allowNarrowGranularity || options?.allowNarrowGranularity)

		let allowedGranularities: readonly TDateBucketGranularity[] = DEFAULT_ALLOWED_DATE_GRANULARITIES
		allowedGranularities = intersectGranularities(allowedGranularities, options?.policy?.defaultAllowedDateGranularities)
		allowedGranularities = intersectGranularities(allowedGranularities, policy?.allowedGranularities)
		allowedGranularities = intersectGranularities(allowedGranularities, config.allowedGranularities)
		allowedGranularities = intersectGranularities(allowedGranularities, options?.allowedGranularities)

		if (!allowedGranularities.includes(granularity)) {
			const allowedLabel = allowedGranularities.length > 0 ? allowedGranularities.join(', ') : 'year'
			if (!allowNarrowGranularity) {
				if (policy?.classification === 'sensitiveDate') {
					throw new Error(
						`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Sensitive date field "${fieldName ?? 'field'}" cannot use '${granularity}' granularity (allowed: ${allowedLabel}). Use 'year' or 'quarter', or pass allowNarrowGranularity: true.`
					)
				}
				if (granularity === 'day') {
					throw new Error(
						`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Day-precision date bucketing${fieldLabel} creates 1:1 exact-value calendar-date buckets that leak exact values and bypass minimum width protections (allowed coarse granularities: ${allowedLabel}). Use a coarser granularity or explicitly opt in on this field with allowNarrowGranularity: true.`
					)
				}
				throw new Error(
					`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Date bucket granularity '${granularity}'${fieldLabel} is too narrow (allowed coarse granularities: ${allowedLabel}). Use a coarser granularity or explicitly opt in on this field with allowNarrowGranularity: true.`
				)
			}
			if (policy?.classification === 'sensitiveDate') {
				console.warn(
					`[EncryptionProvider] High-sensitivity date field "${fieldName ?? 'field'}" uses fine '${granularity}' bucketing via allowNarrowGranularity. Deterministic shadow buckets leak temporal profiles; prefer 'year' or 'quarter' granularity, or leave unindexed.`
				)
			} else {
				console.warn(
					`[EncryptionProvider] Fine date bucket granularity '${granularity}'${fieldLabel} enabled via allowNarrowGranularity. ${
						granularity === 'day'
							? 'Day-precision buckets expose exact calendar dates (1:1 exact-value leakage).'
							: 'Deterministic shadow buckets leak temporal frequency distributions.'
					}`
				)
			}
			return { warned: true }
		}
	}

	return { warned: false }
}

/**
 * Validates a range bucket configuration against explicit classification, universal safe defaults,
 * and schema/class policy rules.
 *
 * - Throws `ERR_RANGE_BUCKET_SENSITIVE_FIELD` for sensitive fields (declared via `sensitivity` / `fieldPolicies`,
 *   or escalated via defense-in-depth token matching) unless `allowSensitiveBucket: true` is set.
 * - Throws `ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD` when `requireClassification` is active (default: `true`)
 *   and the field does not declare an explicit sensitivity classification (`'standard'` or a sensitive class)
 *   via `config.sensitivity`, `options.sensitivity`, or `rangeBucketPolicy.fieldPolicies`. Pass
 *   `rangeBucketPolicy: { requireClassification: false }` (or `requireClassification: false`) only as a
 *   temporary migration opt-out (emits a warning while keeping universal floors and heuristics active).
 * - Throws `ERR_BUCKET_INVALID_THRESHOLDS` when a tier/threshold config contains non-finite values
 *   (`NaN`, `Infinity`, `-Infinity`, or non-numbers).
 * - Throws `ERR_BUCKET_STEP_TOO_NARROW` when a numeric bucket width/gap is below the effective floor
 *   (per-class floor or universal `DEFAULT_MIN_BUCKET_STEP` = 100 — never weakened by `minStep`) or when a
 *   bounded numeric domain produces more than `DEFAULT_MAX_BUCKET_COUNT` (200) buckets, unless
 *   `allowNarrowStep: true` is explicitly set (and `step > 0`). For open-ended stepped configs, the
 *   bucket count cap is enforced across observed indexed buckets (`CSearchIndex`) and resolved range buckets
 *   (`resolveBucketsForRange`, `rewriteEncryptedFilters`).
 * - Throws `ERR_BUCKET_STEP_TOO_NARROW` when ANY date field uses fine granularity (`'day'`, `'week'`),
 *   or when a sensitive date field uses `'month'`, unless `allowNarrowGranularity: true` is explicitly
 *   opted in on that field.
 */
export function validateRangeBucketConfig(
	config: TRangeBucketConfig,
	fieldName?: string,
	options?: IRangeBucketValidationOptions
): void {
	_validateRangeBucketConfigInternal(config, fieldName, options)
}

/**
 * Safely parses any date string, Unix timestamp (in seconds or ms), or Date instance.
 */
export function parseDateValue(val: unknown): Date | null {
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

function _computeDateBucketCore(
	val: unknown,
	granularity: TDateBucketGranularity = 'month'
): string | undefined {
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
 * Computes a deterministic string shadow bucket key for a date or timestamp.
 * Supported granularities: 'year', 'quarter', 'month', 'week', 'day'.
 * Always enforces universal coarse date granularity protections (rejecting 'day' and 'week'
 * unless `allowNarrowGranularity: true` is explicitly opted in) and sensitive-field rules.
 */
export function computeDateBucket(
	val: unknown,
	granularity: TDateBucketGranularity = 'month',
	optionsOrFieldName?: TDirectBucketValidationArg,
	maybeOptions?: IRangeBucketValidationOptions
): string | undefined {
	const { fieldName, options } = resolveDirectBucketValidation(optionsOrFieldName, maybeOptions)
	validateRangeBucketConfig(
		{
			type: 'date',
			granularity,
			sensitivity: options?.sensitivity,
			allowedGranularities: options?.allowedGranularities,
			allowNarrowGranularity: options?.allowNarrowGranularity,
			allowSensitiveBucket: options?.allowSensitiveBucket
		},
		fieldName,
		options
	)
	return _computeDateBucketCore(val, granularity)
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

function _computeSteppedBucketCore(val: unknown, step: number, min: number = 0): string | undefined {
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
	val: unknown,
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
			sensitivity: options?.sensitivity,
			minStep: options?.minStep,
			minBucketWidth: options?.minBucketWidth,
			maxBucketCount: options?.maxBucketCount,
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

function _computeTierBucketCore(val: unknown, rawThresholds: number[]): string | undefined {
	const num = parseNumericValue(val)
	if (num === null || !Array.isArray(rawThresholds) || rawThresholds.length === 0) return undefined

	const thresholds = rawThresholds.filter((t): t is number => typeof t === 'number' && Number.isFinite(t)).sort((a, b) => a - b)
	if (thresholds.length === 0) return undefined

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
	val: unknown,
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
				sensitivity: options?.sensitivity,
				minStep: options?.minStep,
				minBucketWidth: options?.minBucketWidth,
				maxBucketCount: options?.maxBucketCount,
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
	const thresholds = rawThresholds.filter((t): t is number => typeof t === 'number' && Number.isFinite(t)).sort((a, b) => a - b)
	if (thresholds.length === 0) return null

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
export function computeRangeBucketUnchecked(val: unknown, config: TRangeBucketConfig): string | undefined {
	if (!config || typeof config !== 'object') return undefined

	if (config.type === 'date') {
		return _computeDateBucketCore(val, config.granularity)
	}

	if (config.type === 'stepped') {
		return _computeSteppedBucketCore(val, config.step, config.min)
	}

	if (config.type === 'tier' || config.type === 'threshold') {
		return _computeTierBucketCore(val, config.thresholds)
	}

	return undefined
}

/**
 * Computes a shadow range bucket key for any value according to its configuration.
 * Validates the configuration via `validateRangeBucketConfig`.
 */
export function computeRangeBucket(
	val: unknown,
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

	if (config.type === 'tier' || config.type === 'threshold') {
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
export function compareRangeBuckets(a: unknown, b: unknown, config?: TRangeBucketConfig): number {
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
	return (a as string | number) < (b as string | number) ? -1 : (a as string | number) > (b as string | number) ? 1 : 0
}

function extractBetweenBounds(targetVal: unknown, isDate: boolean): { min: number | null; max: number | null } {
	const parse = (v: unknown): number | null =>
		isDate ? (parseDateValue(v)?.getTime() ?? null) : parseNumericValue(v)

	if (Array.isArray(targetVal)) {
		return { min: parse(targetVal[0]), max: parse(targetVal[1]) }
	}
	if (targetVal && typeof targetVal === 'object') {
		const obj = targetVal as Record<string, unknown>
		const rawMin = obj.min ?? obj.gte ?? obj.gt ?? obj.from ?? obj.start
		const rawMax = obj.max ?? obj.lte ?? obj.lt ?? obj.to ?? obj.end
		if (rawMin !== undefined || rawMax !== undefined) {
			return { min: parse(rawMin), max: parse(rawMax) }
		}
		const values = Object.values(obj)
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
	targetVal: unknown,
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
	targetVal: unknown,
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
		const b = _computeDateBucketCore(cur, granularity)
		if (b) buckets.add(b)
		count++
		cur = advanceBucketStartDate(cur, granularity)
	}
	return buckets
}

function emitSteppedIndexRange(
	startIdx: number,
	endIdx: number,
	baseMin: number,
	step: number,
	steppedCap?: {
		allowNarrow: boolean
		effectiveMaxBucketCount: number
		fieldName?: string
		alreadyWarned: boolean
	}
): Set<string> {
	const matching = new Set<string>()
	if (endIdx < startIdx) return matching
	const bucketCount = endIdx - startIdx + 1
	if (steppedCap && bucketCount > steppedCap.effectiveMaxBucketCount) {
		const fieldLabel = steppedCap.fieldName ? ` on field "${steppedCap.fieldName}"` : ''
		if (!steppedCap.allowNarrow) {
			const rangeLower = baseMin + startIdx * step
			const rangeUpper = baseMin + endIdx * step
			const minRecommendedStep = Math.ceil((rangeUpper - rangeLower) / steppedCap.effectiveMaxBucketCount)
			throw new Error(
				`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Stepped bucket width ${step}${fieldLabel} generates ${bucketCount} buckets across range [${rangeLower}, ${rangeUpper}] (exceeds safe maximum ${steppedCap.effectiveMaxBucketCount}). Increase step to >= ${minRecommendedStep} or pass allowNarrowStep: true.`
			)
		}
		if (!steppedCap.alreadyWarned) {
			console.warn(
				`[EncryptionProvider] High-density stepped range resolution (${step} -> ${bucketCount} buckets > ${steppedCap.effectiveMaxBucketCount})${fieldLabel} enabled via allowNarrowStep. Deterministic shadow buckets leak ordering and frequency distributions.`
			)
			steppedCap.alreadyWarned = true
		}
	}
	if (bucketCount > MAX_GENERATED_BUCKETS) {
		throw new Error(
			`[EncryptionProvider] ERR_BUCKET_RANGE_UNBOUNDED: Stepped bucket span (${bucketCount} buckets) exceeds maximum generated bucket safety limit (${MAX_GENERATED_BUCKETS}). Supply knownBuckets or narrow domain bounds.`
		)
	}
	for (let idx = startIdx; idx <= endIdx; idx++) {
		const lower = baseMin + idx * step
		matching.add(`${lower}-${lower + step - 1}`)
	}
	return matching
}

function _resolveBucketsForRangeCore(
	operator: string,
	targetValue: unknown,
	config: TRangeBucketConfig,
	knownBuckets?: Iterable<string>,
	steppedCap?: {
		allowNarrow: boolean
		effectiveMaxBucketCount: number
		fieldName?: string
		alreadyWarned: boolean
	}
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
	if (config.type === 'tier' || config.type === 'threshold') {
		const rawTier = config as ITierRangeBucketConfig
		const thresholds = Array.isArray(rawTier.thresholds)
			? rawTier.thresholds.filter((t): t is number => typeof t === 'number' && Number.isFinite(t)).sort((a, b) => a - b)
			: []
		if (thresholds.length === 0) return matching
		const candidateKeys: string[] = [
			`<${thresholds[0]}`,
			...thresholds.slice(0, -1).map((t, i) => `${t}-${thresholds[i + 1] - 1}`),
			`>=${thresholds[thresholds.length - 1]}`
		]
		for (const key of candidateKeys) {
			const interval = getTierBucketRange(key, thresholds)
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
			if (config.type === 'stepped' && steppedCap && matching.size > steppedCap.effectiveMaxBucketCount) {
				const fieldLabel = steppedCap.fieldName ? ` on field "${steppedCap.fieldName}"` : ''
				if (!steppedCap.allowNarrow) {
					throw new Error(
						`[EncryptionProvider] ERR_BUCKET_STEP_TOO_NARROW: Stepped bucket width ${config.step}${fieldLabel} produced ${matching.size} buckets for "${operator}" (exceeds safe maximum ${steppedCap.effectiveMaxBucketCount}). Increase step or pass allowNarrowStep: true.`
					)
				}
				if (!steppedCap.alreadyWarned) {
					console.warn(
						`[EncryptionProvider] High-density stepped range resolution (${config.step} -> ${matching.size} buckets > ${steppedCap.effectiveMaxBucketCount})${fieldLabel} enabled via allowNarrowStep. Deterministic shadow buckets leak ordering and frequency distributions.`
					)
					steppedCap.alreadyWarned = true
				}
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

		const rawLower = config.min ?? config.floor
		const rawUpper = config.max ?? config.ceiling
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
			return emitSteppedIndexRange(startIdx, maxIdx, baseMin, step, steppedCap)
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
			return emitSteppedIndexRange(minIdx, endIdx, baseMin, step, steppedCap)
		}

		if (isBetween) {
			const { min: v1, max: v2 } = extractBetweenBounds(targetValue, false)
			if (v1 !== null && v2 !== null) {
				const min = Math.min(v1, v2)
				const max = Math.max(v1, v2)
				const startIdx = Math.floor((min - baseMin) / step)
				const endIdx = Math.floor((max - baseMin) / step)
				return emitSteppedIndexRange(startIdx, endIdx, baseMin, step, steppedCap)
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
			return emitSteppedIndexRange(minIdx, maxIdx, baseMin, step, steppedCap)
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
	targetValue: unknown,
	config: TRangeBucketConfig,
	knownBuckets?: Iterable<string>
): Set<string> {
	return _resolveBucketsForRangeCore(operator, targetValue, config, knownBuckets)
}

/**
 * Resolves candidate shadow bucket keys for a pre-validated configuration while still enforcing
 * the stepped maximum bucket count cap across observed `knownBuckets` or generated range buckets.
 */
export function resolveBucketsForRangeWithCap(
	operator: string,
	targetValue: unknown,
	config: TRangeBucketConfig,
	knownBuckets?: Iterable<string>,
	fieldName?: string,
	options?: IRangeBucketValidationOptions,
	alreadyWarned: boolean = false
): Set<string> {
	if (!config || typeof config !== 'object') return new Set()
	if (config.type === 'stepped') {
		let warned = alreadyWarned
		if (knownBuckets !== undefined) {
			const obs = validateObservedSteppedBuckets(config, knownBuckets, fieldName, options, warned)
			warned = obs.warned
		}
		const { allowNarrow, effectiveMaxBucketCount } = resolveSteppedBucketCapParams(config, fieldName, options)
		return _resolveBucketsForRangeCore(operator, targetValue, config, knownBuckets, {
			allowNarrow,
			effectiveMaxBucketCount,
			fieldName,
			alreadyWarned: warned
		})
	}
	return _resolveBucketsForRangeCore(operator, targetValue, config, knownBuckets)
}

/**
 * Resolves all candidate shadow bucket keys for a filter operator and target value.
 * Validates the range bucket configuration via `validateRangeBucketConfig` (enforcing
 * `ERR_RANGE_BUCKET_SENSITIVE_FIELD`, `ERR_BUCKET_INVALID_THRESHOLDS`, and `ERR_BUCKET_STEP_TOO_NARROW`),
 * caps open-ended stepped bucket counts/observed domains at `effectiveMaxBucketCount`, and enforces the
 * sound-or-throw range contract (`ERR_BUCKET_RANGE_UNBOUNDED`).
 */
export function resolveBucketsForRange(
	operator: string,
	targetValue: unknown,
	config: TRangeBucketConfig,
	knownBuckets?: Iterable<string>,
	fieldName?: string,
	options?: IRangeBucketValidationOptions
): Set<string> {
	if (!config || typeof config !== 'object') return new Set()
	const { warned } = _validateRangeBucketConfigInternal(config, fieldName, options)
	return resolveBucketsForRangeWithCap(operator, targetValue, config, knownBuckets, fieldName, options, warned)
}
