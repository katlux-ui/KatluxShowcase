import { describe, it, expect } from 'vitest'
import { EDataFilterOperator } from '../../../services/types'
import { hasUnindexedEncryptedFilter } from '../../../services/DataProvider/dataProviderHelpers/paginationBatchHelpers'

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
})
