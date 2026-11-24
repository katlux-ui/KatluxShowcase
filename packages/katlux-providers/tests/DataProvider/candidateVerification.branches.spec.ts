import { describe, it, expect } from 'vitest'
import { extractEncryptionNormalizeOptions, normalizeServerFilter, shouldPostVerifyServerFilter } from '../../services/DataProvider/candidateVerification'
import { EDataFilterOperator } from '../../services/types'

describe('candidateVerification branch coverage', () => {
	it('extractEncryptionNormalizeOptions handles missing and configured options', () => {
		expect(extractEncryptionNormalizeOptions(undefined)).toBeUndefined()
		expect(extractEncryptionNormalizeOptions({ enabled: true } as any)).toBeUndefined()
		expect(extractEncryptionNormalizeOptions({ enabled: true, locale: 'tr', asciiFold: true } as any)).toEqual({
			locale: 'tr',
			asciiFold: true,
			normalizer: undefined
		})
	})

	it('normalizeServerFilter handles null, inactive, shorthand descriptors, and compound arrays', () => {
		expect(normalizeServerFilter(null)).toBeNull()
		expect(normalizeServerFilter({ active: false })).toBeNull()

		const res1 = normalizeServerFilter({ field: 'name', operator: EDataFilterOperator.Contains, value: 'ali', active: true })
		expect(res1).toBeTruthy()

		const res2 = normalizeServerFilter({
			and: [
				{ field: 'a', val: 1 },
				{ field: 'b', target: 2 }
			]
		})
		expect(res2).toBeTruthy()
	})

	it('covers shouldPostVerifyServerFilter', () => {
		const enc: any = { enabled: true, fields: ['name'] }
		expect(shouldPostVerifyServerFilter(null, enc)).toBe(false)
		expect(shouldPostVerifyServerFilter({ field: { name: 'a' }, operator: EDataFilterOperator.Contains, active: true }, enc)).toBe(true)
	})
})

