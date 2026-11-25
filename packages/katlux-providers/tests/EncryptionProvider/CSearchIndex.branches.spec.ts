import { describe, it, expect } from 'vitest'
import { CSearchIndex } from '../../services/EncryptionProvider/CSearchIndex'

describe('CSearchIndex branch coverage', () => {
	it('validates keyMaterial and manages indexedFields, rangeBuckets, and decryptedRowResolver', () => {
		expect(() => new CSearchIndex(null as any)).toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)

		const idx = new CSearchIndex('secret-key', ['name'], {
			minSearchLength: 2,
			rangeBuckets: { price: { type: 'stepped', step: 100 } }
		})

		expect(idx.minSearchLength).toBe(2)
		expect(idx.indexedFields).toContain('name')
		expect(idx.indexedFields).toContain('price')
		expect(idx.isFieldIndexed('name')).toBe(true)
		expect(idx.isFieldIndexed('other')).toBe(false)

		idx.setFields([])
		expect(idx.isFieldIndexed('other')).toBe(true)

		expect(idx.hasDecryptedRowResolver()).toBe(false)
		idx.setDecryptedRowResolver((r) => r)
		expect(idx.hasDecryptedRowResolver()).toBe(true)

		expect(idx.getBucketsForField('price')).toBeInstanceOf(Set)
		idx.setRangeBuckets({ score: { type: 'stepped', step: 100 } })
		expect(idx.indexedFields).toContain('score')
	})
})

