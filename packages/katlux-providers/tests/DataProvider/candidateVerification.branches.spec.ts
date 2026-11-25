import { describe, it, expect } from 'vitest'
import {
	extractEncryptionNormalizeOptions,
	normalizeServerFilter,
	shouldPostVerifyServerFilter,
	verifyServerCandidateRows
} from '../../services/DataProvider/candidateVerification'
import { EDataFilterOperator } from '../../services/types'

describe('candidateVerification branch coverage', () => {
	it('extractEncryptionNormalizeOptions handles undefined and configured options', () => {
		expect(extractEncryptionNormalizeOptions(undefined)).toBeUndefined()
		expect(extractEncryptionNormalizeOptions({ enabled: true } as any)).toBeUndefined()
		expect(extractEncryptionNormalizeOptions({ enabled: true, locale: 'tr', asciiFold: true } as any)).toEqual({
			locale: 'tr',
			asciiFold: true,
			normalizer: undefined
		})
	})

	it('normalizeServerFilter handles null, inactive, field+val/target, compound shorthands, and nested objects', () => {
		expect(normalizeServerFilter(null)).toBeNull()
		expect(normalizeServerFilter({ active: false, a: 1 })).toBeNull()
		expect(normalizeServerFilter({ field: 'name', val: 'alice' })?.operator).toBe(EDataFilterOperator.Equal)
		expect(normalizeServerFilter({ field: 'name', target: 'bob' })?.operator).toBe(EDataFilterOperator.Equal)
		expect(normalizeServerFilter({ and: [{ field: 'a', value: 1 }] })?.operator).toBe(EDataFilterOperator.And)
		expect(normalizeServerFilter({ operator: EDataFilterOperator.Or, field: { f1: { field: 'a', value: 1 } } })?.operator).toBe(EDataFilterOperator.Or)
		expect(normalizeServerFilter({ operator: EDataFilterOperator.Equal, field: { and: [{ a: 1 }] } })?.operator).toBe(EDataFilterOperator.And)
	})

	it('shouldPostVerifyServerFilter and verifyServerCandidateRows handle encrypted fields and range/contains', () => {
		const enc = { enabled: true, fields: ['name', 'age'] } as any
		expect(shouldPostVerifyServerFilter({ operator: EDataFilterOperator.Contains, field: { name: 'ab' }, active: true }, enc)).toBe(true)
		expect(shouldPostVerifyServerFilter({ operator: EDataFilterOperator.GreaterThan, field: { age: 10 }, active: true }, enc)).toBe(true)
		expect(shouldPostVerifyServerFilter(null, enc)).toBe(false)

		const rows = [{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }]
		const verified = verifyServerCandidateRows(rows, { operator: EDataFilterOperator.Equal, field: { name: 'Alice' }, active: true }, enc)
		expect(verified).toBeDefined()
	})
})
