import { describe, it, expect } from 'vitest'
import { EDataFilterOperator } from '#providers/types'
import { hasUnindexedEncryptedFilter } from '#providers/DataProvider/dataProviderHelpers/paginationBatchHelpers'

describe('hasUnindexedEncryptedFilter (TASK-088)', () => {
	const sampleRows = [{ id: 1, name: { __encrypted: true }, age: { __encrypted: true }, role: 'admin' }]
	const isFieldEncrypted = (field: string) => field === 'name' || field === 'age'
	const searchIndex = {
		isFieldIndexed: (field: string) => field === 'name',
		minSearchLength: 3
	}
	const encryption = {
		rangeBuckets: { age: { step: 10 } }
	} as any

	it('returns false when encryption is disabled or filter is inactive', () => {
		expect(
			hasUnindexedEncryptedFilter(false, { field: 'name', operator: EDataFilterOperator.Contains, value: 'a', active: true } as any, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(false)
		expect(
			hasUnindexedEncryptedFilter(true, { field: 'name', operator: EDataFilterOperator.Contains, value: 'a', active: false } as any, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(false)
	})

	it('returns false for indexed exact match and >= minSearchLength substring queries', () => {
		expect(
			hasUnindexedEncryptedFilter(true, { field: 'name', operator: EDataFilterOperator.Equal, value: 'alice', active: true } as any, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(false)
		expect(
			hasUnindexedEncryptedFilter(true, { field: 'name', operator: EDataFilterOperator.Contains, value: 'ali', active: true } as any, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(false)
	})

	it('returns true for substring queries shorter than minSearchLength', () => {
		expect(
			hasUnindexedEncryptedFilter(true, { field: 'name', operator: EDataFilterOperator.Contains, value: 'al', active: true } as any, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(true)
		expect(
			hasUnindexedEncryptedFilter(true, { field: 'name', operator: EDataFilterOperator.Contains, value: 'a', active: true } as any, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(true)
	})

	it('returns true for regex or unsupported operators on indexed encrypted fields', () => {
		expect(
			hasUnindexedEncryptedFilter(true, { field: 'name', operator: 'regex' as any, value: '^a.*', active: true } as any, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(true)
	})

	it('handles rangeBuckets: allows range operators, rejects non-range operators', () => {
		expect(
			hasUnindexedEncryptedFilter(true, { field: 'age', operator: EDataFilterOperator.GreaterThan, value: 20, active: true } as any, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(false)
		expect(
			hasUnindexedEncryptedFilter(true, { field: 'age', operator: EDataFilterOperator.Equal, value: 20, active: true } as any, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(true)
	})

	it('detects unindexed conditions inside compound filters', () => {
		expect(
			hasUnindexedEncryptedFilter(
				true,
				{
					operator: EDataFilterOperator.And,
					value: [
						{ field: 'name', operator: EDataFilterOperator.Equal, value: 'alice', active: true } as any,
						{ field: 'name', operator: EDataFilterOperator.Contains, value: 'al', active: true } as any
					],
					active: true
				} as any,
				sampleRows,
				isFieldEncrypted,
				searchIndex,
				encryption
			)
		).toBe(true)
	})

	it('enforces minSearchLength after normalization on both object-map and direct filter shapes', () => {
		const foldEncryption = { ...encryption, asciiFold: true }
		const stripPunctEncryption = { ...encryption, normalizer: (s: string) => s.replace(/[^a-z0-9]/g, '') }

		// Object-map filter shape: >= 3 normalized chars returns false; < 3 normalized chars returns true
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.Contains, field: { name: '  ali  ' }, active: true }, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(false)
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.Contains, field: { name: '  al  ' }, active: true }, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(true)
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.Contains, field: { name: '\u3000al\u3000' }, active: true }, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(true)

		// Unicode contraction below 3 chars -> returns true (cannot rely on trigram index)
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.Contains, field: { name: 'e\u0301a' }, active: true }, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(true)
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.Contains, field: { name: '\u0130\u0307a' }, active: true }, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(true)
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.Contains, field: { name: 'a\u0300\u0301' }, active: true }, sampleRows, isFieldEncrypted, searchIndex, foldEncryption)
		).toBe(true)
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.Contains, field: { name: 'a-b' }, active: true }, sampleRows, isFieldEncrypted, searchIndex, stripPunctEncryption)
		).toBe(true)

		// Unicode expansion to >= 3 chars -> returns false (trigram index applies)
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.Contains, field: { name: '\uFB03' }, active: true }, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(false)
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.Contains, field: { name: 'ＡＢＣ' }, active: true }, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(false)
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.Contains, field: { name: 'aß' }, active: true }, sampleRows, isFieldEncrypted, searchIndex, foldEncryption)
		).toBe(false)

		// Scalar In is treated as substring (checks minSearchLength), whereas array In is exact match
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.In, field: { name: '  al  ' }, active: true }, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(true)
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.In, field: { name: '  ali  ' }, active: true }, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(false)
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.In, field: { name: ['al', 'bo'] }, active: true }, sampleRows, isFieldEncrypted, searchIndex, encryption)
		).toBe(false)

		// Custom minSearchLength > 3 and floor clamping for < 3
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.Contains, field: { name: 'ali' }, active: true }, sampleRows, isFieldEncrypted, { ...searchIndex, minSearchLength: 4 }, encryption)
		).toBe(true)
		expect(
			hasUnindexedEncryptedFilter(true, { operator: EDataFilterOperator.Contains, field: { name: 'al' }, active: true }, sampleRows, isFieldEncrypted, { ...searchIndex, minSearchLength: 2 }, encryption)
		).toBe(true)
	})
})
