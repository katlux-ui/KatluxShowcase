import { EDataFilterOperator } from '../types'
import type {
	TRangeBucketConfig,
	TDateBucketGranularity,
	IDateRangeBucketConfig,
	ISteppedRangeBucketConfig,
	ITierRangeBucketConfig
} from './types/search'

/**
 * Safely parses any date string, Unix timestamp (in seconds or ms), or Date instance.
 */
export function parseDateValue(val: any): Date | null {
	if (val === null || val === undefined || val === '') return null
	if (val instanceof Date) {
		return isNaN(val.getTime()) ? null : val
	}
	if (typeof val === 'number') {
		if (isNaN(val)) return null
		// Heuristic: unix timestamp in seconds (< 1e11) vs milliseconds (>= 1e11)
		const ms = val < 1e11 ? val * 1000 : val
		const d = new Date(ms)
		return isNaN(d.getTime()) ? null : d
	}
	if (typeof val === 'string') {
		const d = new Date(val)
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

/**
 * Computes a stepped numeric shadow bucket key (e.g. 10000 step -> '0-9999', '10000-19999').
 */
export function computeSteppedBucket(val: any, step: number, min: number = 0): string | undefined {
	const num = parseNumericValue(val)
	if (num === null || !step || step <= 0) return undefined

	const offset = num - min
	const stepIndex = Math.floor(offset / step)
	const lower = min + stepIndex * step
	const upper = lower + step - 1

	return `${lower}-${upper}`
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

/**
 * Computes a threshold / tier shadow bucket key (e.g. [0, 25000, 50000] -> '<0', '0-24999', '25000-49999', '>=50000').
 */
export function computeTierBucket(val: any, rawThresholds: number[]): string | undefined {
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
 * Computes a shadow range bucket key for any value according to its configuration.
 */
export function computeRangeBucket(val: any, config: TRangeBucketConfig): string | undefined {
	if (!config || typeof config !== 'object') return undefined

	if (config.type === 'date') {
		return computeDateBucket(val, config.granularity)
	}

	if (config.type === 'stepped') {
		return computeSteppedBucket(val, config.step, config.min)
	}

	if (config.type === 'tier' || (config as any).type === 'threshold') {
		return computeTierBucket(val, config.thresholds)
	}

	return undefined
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
 * Resolves the set of eligible shadow bucket keys that satisfy a given range comparison query.
 *
 * @param operator - Range operator: '>', '>=', '<', '<=', 'between', '==', '!=', 'in'
 * @param targetValue - Plaintext target comparison value (number, date string, timestamp, or tuple for between)
 * @param config - Range bucketing configuration ('date', 'stepped', or 'tier')
 * @param knownBuckets - Optional iterable of all unique bucket keys present in the indexed dataset
 */
export function resolveBucketsForRange(
	operator: string,
	targetValue: any,
	config: TRangeBucketConfig,
	knownBuckets?: Iterable<string>
): Set<string> {
	const matching = new Set<string>()
	if (!config || typeof config !== 'object') return matching

	const isDate = config.type === 'date'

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

	// When known buckets are not provided:
	// For tier bucketing: enumerate all discrete tier categories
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

	// For single equality / in with discrete value:
	const op = String(operator).toLowerCase().trim()
	if (op === EDataFilterOperator.Equal || op === '===' || op === 'eq') {
		const singleBucket = computeRangeBucket(targetValue, config)
		if (singleBucket) matching.add(singleBucket)
		return matching
	}

	if (op === EDataFilterOperator.In && Array.isArray(targetValue)) {
		for (const item of targetValue) {
			const b = computeRangeBucket(item, config)
			if (b) matching.add(b)
		}
		return matching
	}

	// For between queries on stepped intervals without knownBuckets:
	if (op === EDataFilterOperator.Between && config.type === 'stepped' && Array.isArray(targetValue) && targetValue.length >= 2) {
		const v1 = parseNumericValue(targetValue[0])
		const v2 = parseNumericValue(targetValue[1])
		if (v1 !== null && v2 !== null) {
			const min = Math.min(v1, v2)
			const max = Math.max(v1, v2)
			const baseMin = config.min ?? 0
			const step = config.step
			const startIdx = Math.floor((min - baseMin) / step)
			const endIdx = Math.floor((max - baseMin) / step)
			for (let idx = startIdx; idx <= endIdx; idx++) {
				const lower = baseMin + idx * step
				matching.add(`${lower}-${lower + step - 1}`)
			}
		}
	}

	return matching
}
