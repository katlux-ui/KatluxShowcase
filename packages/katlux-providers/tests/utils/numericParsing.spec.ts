import { describe, it, expect } from 'vitest'
import { parseNumericValue } from '#providers/utils/numericParsing'
import {
	parseNumericValue as rangeBucketingParseNumericValue,
	computeRangeBucket,
	resolveBucketsForRange
} from '#providers/EncryptionProvider/rangeBucketing'
import {
	compareValues,
	applyOperator,
	filterData
} from '#providers/utils/filterLogic'
import { verifyServerCandidateRows } from '#providers/DataProvider/candidateVerification'
import { EDataFilterOperator } from '#providers/types'
import type { TRangeBucketConfig } from '#providers/types/encryption/search'

describe('parseNumericValue', () => {
	describe('1. Unified Export & Primitives', () => {
		it('shares the exact same parser function reference with rangeBucketing', () => {
			expect(rangeBucketingParseNumericValue).toBe(parseNumericValue)
		})

		it('handles finite primitive numbers and normalizes -0 to 0', () => {
			expect(parseNumericValue(0)).toBe(0)
			expect(Object.is(parseNumericValue(-0), 0)).toBe(true)
			expect(parseNumericValue(42)).toBe(42)
			expect(parseNumericValue(42.5)).toBe(42.5)
			expect(parseNumericValue(-100000)).toBe(-100000)
			expect(parseNumericValue(1e5)).toBe(100000)
		})

		it('returns null for non-finite numbers, nullish, empty, and non-numeric types', () => {
			expect(parseNumericValue(NaN)).toBeNull()
			expect(parseNumericValue(Infinity)).toBeNull()
			expect(parseNumericValue(-Infinity)).toBeNull()
			expect(parseNumericValue(null)).toBeNull()
			expect(parseNumericValue(undefined)).toBeNull()
			expect(parseNumericValue('')).toBeNull()
			expect(parseNumericValue('   ')).toBeNull()
			expect(parseNumericValue(true)).toBeNull()
			expect(parseNumericValue(false)).toBeNull()
			expect(parseNumericValue({})).toBeNull()
			expect(parseNumericValue([])).toBeNull()
			expect(parseNumericValue(new Date('2026-01-01T00:00:00Z'))).toBeNull()
		})
	})

	describe('2. Currency Symbols, Codes & Sign Placement', () => {
		it('parses currency symbols and country-prefixed symbols', () => {
			expect(parseNumericValue('$100,000')).toBe(100000)
			expect(parseNumericValue('$1,234.50')).toBe(1234.5)
			expect(parseNumericValue('€1.234,56')).toBe(1234.56)
			expect(parseNumericValue('1.234,56 €')).toBe(1234.56)
			expect(parseNumericValue('1.234,56€')).toBe(1234.56)
			expect(parseNumericValue('£500')).toBe(500)
			expect(parseNumericValue('¥10,000')).toBe(10000)
			expect(parseNumericValue('₺1.500,00')).toBe(1500)
			expect(parseNumericValue('₹1,00,000.50')).toBe(100000.5)
			expect(parseNumericValue('US$ 1,234.56')).toBe(1234.56)
			expect(parseNumericValue('R$ 2.500,00')).toBe(2500)
		})

		it('parses ISO 4217 currency codes as prefix or suffix', () => {
			expect(parseNumericValue('USD 100,000')).toBe(100000)
			expect(parseNumericValue('USD $100,000')).toBe(100000)
			expect(parseNumericValue('100,000 USD')).toBe(100000)
			expect(parseNumericValue('$100,000 USD')).toBe(100000)
			expect(parseNumericValue('EUR 1.234,56')).toBe(1234.56)
			expect(parseNumericValue('1.234,56 EUR')).toBe(1234.56)
			expect(parseNumericValue('TRY 1.500,00')).toBe(1500)
			expect(parseNumericValue('1.500,00 TRY')).toBe(1500)
			expect(parseNumericValue("CHF 1'234.56")).toBe(1234.56)
			expect(parseNumericValue('5000 kr')).toBe(5000)
			expect(parseNumericValue('100 Ft')).toBe(100)
		})

		it('parses leading signs, post-currency signs, Unicode minus, and accounting negatives', () => {
			expect(parseNumericValue('-$100,000')).toBe(-100000)
			expect(parseNumericValue('$-100,000')).toBe(-100000)
			expect(parseNumericValue('+$100,000')).toBe(100000)
			expect(parseNumericValue('−$100,000')).toBe(-100000)
			expect(parseNumericValue('-€1.234,56')).toBe(-1234.56)
			expect(parseNumericValue('€ -1.234,56')).toBe(-1234.56)
			expect(parseNumericValue('($1,234.56)')).toBe(-1234.56)
			expect(parseNumericValue('$(1,234.56)')).toBe(-1234.56)
			expect(parseNumericValue('(1,234.56 USD)')).toBe(-1234.56)
			expect(Object.is(parseNumericValue('-$0.00'), 0)).toBe(true)
		})

		it('rejects malformed currency strings, double signs, and non-currency words/units', () => {
			expect(parseNumericValue('$')).toBeNull()
			expect(parseNumericValue('€')).toBeNull()
			expect(parseNumericValue('USD')).toBeNull()
			expect(parseNumericValue('US$')).toBeNull()
			expect(parseNumericValue('$$100')).toBeNull()
			expect(parseNumericValue('-$-100')).toBeNull()
			expect(parseNumericValue('(-$1,234.56)')).toBeNull()
			expect(parseNumericValue('($-1,234.56)')).toBeNull()
			expect(parseNumericValue('(1)')).toBeNull()
			expect(parseNumericValue('(123)')).toBeNull()
			expect(parseNumericValue('try 100')).toBeNull()
			expect(parseNumericValue('100 ft')).toBeNull()
			expect(parseNumericValue('SKU 100')).toBeNull()
			expect(parseNumericValue('CADence 100')).toBeNull()
			expect(parseNumericValue('abc$100')).toBeNull()
		})
	})

	describe('3. US, European, Indian & Space/Apostrophe Separators', () => {
		it('parses US / international formatted numbers', () => {
			expect(parseNumericValue('100,000')).toBe(100000)
			expect(parseNumericValue('1,234.56')).toBe(1234.56)
			expect(parseNumericValue('1,234,567.89')).toBe(1234567.89)
			expect(parseNumericValue('1,000,000')).toBe(1000000)
			expect(parseNumericValue('42.5')).toBe(42.5)
			expect(parseNumericValue('.5')).toBe(0.5)
			expect(parseNumericValue('-.5')).toBe(-0.5)
			expect(parseNumericValue('42.')).toBe(42)
			expect(parseNumericValue('1.234')).toBe(1.234)
		})

		it('parses European formatted numbers', () => {
			expect(parseNumericValue('1.234,56')).toBe(1234.56)
			expect(parseNumericValue('1.234.567,89')).toBe(1234567.89)
			expect(parseNumericValue('1.000.000')).toBe(1000000)
			expect(parseNumericValue('12,50')).toBe(12.5)
			expect(parseNumericValue('0,125')).toBe(0.125)
			expect(parseNumericValue('1234,56')).toBe(1234.56)
			expect(parseNumericValue('3,14159')).toBe(3.14159)
		})

		it('parses Indian, space/NBSP, and apostrophe grouped numbers', () => {
			expect(parseNumericValue('1,00,000')).toBe(100000)
			expect(parseNumericValue('12,34,567.89')).toBe(1234567.89)
			expect(parseNumericValue('1 234 567,89')).toBe(1234567.89)
			expect(parseNumericValue('1 234 567.89')).toBe(1234567.89)
			expect(parseNumericValue('1\u00A0234,56')).toBe(1234.56)
			expect(parseNumericValue("1'234'567.89")).toBe(1234567.89)
		})

		it('rejects malformed separators, versions, IPs, dates, and alphanumeric strings', () => {
			expect(parseNumericValue('1.2.3')).toBeNull()
			expect(parseNumericValue('192.168.1.1')).toBeNull()
			expect(parseNumericValue('1,2,3')).toBeNull()
			expect(parseNumericValue('1.2,3')).toBeNull()
			expect(parseNumericValue('1,2.3')).toBeNull()
			expect(parseNumericValue('1.2,3.4')).toBeNull()
			expect(parseNumericValue('12 34')).toBeNull()
			expect(parseNumericValue('2026 01 01')).toBeNull()
			expect(parseNumericValue("1'234 567")).toBeNull()
			expect(parseNumericValue(',5')).toBeNull()
			expect(parseNumericValue('5,')).toBeNull()
			expect(parseNumericValue('..')).toBeNull()
			expect(parseNumericValue('--5')).toBeNull()
			expect(parseNumericValue('100-200')).toBeNull()
			expect(parseNumericValue('50%')).toBeNull()
			expect(parseNumericValue('2026-11-11')).toBeNull()
			expect(parseNumericValue('2026-11-11T00:00:00Z')).toBeNull()
			expect(parseNumericValue('abc123')).toBeNull()
			expect(parseNumericValue('123abc')).toBeNull()
			expect(parseNumericValue('A10')).toBeNull()
			expect(parseNumericValue('ID-42')).toBeNull()
		})
	})

	describe('4. Scientific Notation', () => {
		it('parses valid scientific notation strings (including signs, decimal comma, currency)', () => {
			expect(parseNumericValue('1e5')).toBe(100000)
			expect(parseNumericValue('1E5')).toBe(100000)
			expect(parseNumericValue('1e+5')).toBe(100000)
			expect(parseNumericValue('1.5e-3')).toBe(0.0015)
			expect(parseNumericValue('-2.5E+4')).toBe(-25000)
			expect(parseNumericValue('+3.2e2')).toBe(320)
			expect(parseNumericValue('.5e3')).toBe(500)
			expect(parseNumericValue('1,5e3')).toBe(1500)
			expect(parseNumericValue('$1e5')).toBe(100000)
			expect(parseNumericValue('1e-500')).toBe(0)
		})

		it('rejects overflowing or malformed scientific notation and non-decimal literals', () => {
			expect(parseNumericValue('1e309')).toBeNull()
			expect(parseNumericValue('1e')).toBeNull()
			expect(parseNumericValue('e5')).toBeNull()
			expect(parseNumericValue('1e5.2')).toBeNull()
			expect(parseNumericValue('1e2e3')).toBeNull()
			expect(parseNumericValue('NaN')).toBeNull()
			expect(parseNumericValue('Infinity')).toBeNull()
			expect(parseNumericValue('-Infinity')).toBeNull()
			expect(parseNumericValue('0x10')).toBeNull()
		})
	})

	describe('5. Range Bucketing & Candidate Verification Parity (TASK-152)', () => {
		const steppedConfig: TRangeBucketConfig = {
			type: 'stepped',
			step: 10000,
			min: -10000,
			max: 200000,
			sensitivity: 'standard'
		}

		const tierConfig: TRangeBucketConfig = {
			type: 'tier',
			thresholds: [0, 1000, 10000, 100000],
			sensitivity: 'standard'
		}

		const dataset = [
			{ id: 1, amount: '$100,000' },
			{ id: 2, amount: '1.234,56' },
			{ id: 3, amount: '1e5' },
			{ id: 4, amount: '€1.234,56' },
			{ id: 5, amount: '50,000' },
			{ id: 6, amount: '($5,000)' }
		]

		it('computes identical stepped and tier buckets for equivalent formatted representations', () => {
			expect(computeRangeBucket('$100,000', steppedConfig)).toBe('100000-109999')
			expect(computeRangeBucket('1e5', steppedConfig)).toBe('100000-109999')
			expect(computeRangeBucket(100000, steppedConfig)).toBe('100000-109999')

			expect(computeRangeBucket('1.234,56', steppedConfig)).toBe('0-9999')
			expect(computeRangeBucket('€1.234,56', steppedConfig)).toBe('0-9999')
			expect(computeRangeBucket(1234.56, steppedConfig)).toBe('0-9999')

			expect(computeRangeBucket('($5,000)', steppedConfig)).toBe('-10000--1')
			expect(computeRangeBucket('not-a-number', steppedConfig)).toBeUndefined()

			expect(computeRangeBucket('$100,000', tierConfig)).toBe('>=100000')
			expect(computeRangeBucket('1e5', tierConfig)).toBe('>=100000')
			expect(computeRangeBucket('1.234,56', tierConfig)).toBe('1000-9999')
			expect(computeRangeBucket('($5,000)', tierConfig)).toBe('<0')
		})

		it('never drops formatted numeric rows between Stage-1 bucketing and Stage-2 candidate verification', () => {
			const bucketedRows = dataset.map(row => ({
				...row,
				bucket: computeRangeBucket(row.amount, steppedConfig)
			}))

			const runTwoStage = (operator: EDataFilterOperator, value: unknown) => {
				const matchingBuckets = resolveBucketsForRange(operator, value, steppedConfig)
				const stage1Candidates = bucketedRows.filter(r => r.bucket !== undefined && matchingBuckets.has(r.bucket))
				const filter = { operator, field: { amount: value }, active: true }
				const { verifiedRows: stage2Verified } = verifyServerCandidateRows(stage1Candidates, filter, undefined, {
					logTelemetry: false
				})
				const plaintextDirect = filterData(dataset, filter).results
				return {
					stage2Ids: stage2Verified.map(r => r.id),
					plaintextIds: plaintextDirect.map(r => r.id)
				}
			}

			// >= 100000 must keep both '$100,000' and '1e5'
			const gte100k = runTwoStage(EDataFilterOperator.GreaterThanOrEqual, 100000)
			expect(gte100k.stage2Ids).toEqual([1, 3])
			expect(gte100k.plaintextIds).toEqual([1, 3])

			// Between 1000 and 2000 must keep both '1.234,56' and '€1.234,56'
			const betweenEu = runTwoStage(EDataFilterOperator.Between, [1000, 2000])
			expect(betweenEu.stage2Ids).toEqual([2, 4])
			expect(betweenEu.plaintextIds).toEqual([2, 4])

			// Formatted filter bounds ('$50,000' .. '1e5') match 50,000, '$100,000', and '1e5'
			const formattedBounds = runTwoStage(EDataFilterOperator.Between, ['$50,000', '1e5'])
			expect(formattedBounds.stage2Ids).toEqual([1, 3, 5])
			expect(formattedBounds.plaintextIds).toEqual([1, 3, 5])

			// Negative accounting currency '($5,000)' matches < 0
			const negativeFilter = runTwoStage(EDataFilterOperator.LessThan, 0)
			expect(negativeFilter.stage2Ids).toEqual([6])
			expect(negativeFilter.plaintextIds).toEqual([6])
		})

		it('preserves ISO date and non-numeric string comparisons in compareValues and applyOperator', () => {
			expect(compareValues('$100,000', 100000)).toBe(0)
			expect(compareValues('$100,000', 50000)).toBeGreaterThan(0)
			expect(compareValues('1.234,56', 1234.56)).toBe(0)
			expect(compareValues('1e5', '$100,000')).toBe(0)
			expect(applyOperator(EDataFilterOperator.GreaterThan, '$100,000', 50000)).toBe(true)
			expect(applyOperator(EDataFilterOperator.GreaterThan, '1.234,56', 1200)).toBe(true)
			expect(applyOperator(EDataFilterOperator.Equal, '1e5', '1e5')).toBe(true)

			// ISO dates must NOT be hijacked by numeric parsing
			expect(compareValues('2026-01-15', '2026-06-20')).toBeLessThan(0)
			expect(compareValues('2026-01-15T00:00:00Z', new Date('2026-01-15T00:00:00Z'))).toBe(0)

			// Alphanumeric strings must remain lexicographical (not stripped to 10 vs 2)
			expect(compareValues('A10', 'B2')).toBeLessThan(0)
			expect(compareValues('1.2.3', '1.2.4')).toBeLessThan(0)
		})
	})
})
