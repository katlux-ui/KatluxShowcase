import { describe, it, expect } from 'vitest'
import { CSearchIndex } from '../../services/EncryptionProvider/CSearchIndex'

describe('CSearchIndex branch coverage', () => {
	it('validates keyMaterial and manages indexedFields, rangeBuckets, indexing, and disposal', async () => {
		expect(() => new CSearchIndex(null as any)).toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)

		const idx = new CSearchIndex('secret-key-at-least-32-chars-long!', ['name'], {
			minSearchLength: 2,
			rangeBuckets: { price: { type: 'stepped', step: 100, sensitivity: 'standard' } }
		})

		expect(idx.minSearchLength).toBe(2)
		expect(idx.indexedFields).toEqual(expect.arrayContaining(['name', 'price']))
		expect(idx.isFieldIndexed('name')).toBe(true)
		expect(idx.isFieldIndexed('price')).toBe(true)
		expect(idx.isFieldIndexed('other')).toBe(false)

		// Domain-separated deterministic blind index tokens
		const nameToken = await idx.computeToken('Alice', 'name')
		const otherFieldToken = await idx.computeToken('Alice', 'other')
		expect(nameToken).toMatch(/^[a-f0-9]{64}$/)
		expect(await idx.computeToken('  alice  ', 'name')).toBe(nameToken)
		expect(otherFieldToken).not.toBe(nameToken)

		// Indexing rows populates range buckets accurately
		const row1 = { id: 1, name: { __encrypted: true }, price: { __encrypted: true } }
		const row2 = { id: 2, name: { __encrypted: true }, price: { __encrypted: true } }
		await idx.indexRow(row1, { name: 'Alice', price: 150 })
		await idx.indexRow(row2, { name: 'Bob', price: 250 })
		expect(Array.from(idx.getBucketsForField('price')).sort()).toEqual(['100-199', '200-299'])

		// Empty field list switches to wildcard indexing
		idx.setFields([])
		expect(idx.isFieldIndexed('other')).toBe(true)

		expect(idx.hasDecryptedRowResolver()).toBe(false)
		idx.setDecryptedRowResolver((r) => r)
		expect(idx.hasDecryptedRowResolver()).toBe(true)

		idx.setRangeBuckets({ score: { type: 'stepped', step: 100, sensitivity: 'standard' } })
		expect(idx.indexedFields).toContain('score')
		expect(idx.computeRangeBucket(350, 'score')).toBe('300-399')

		// Disposal clears buckets and resolver
		idx.dispose()
		expect(idx.getBucketsForField('price').size).toBe(0)
		expect(idx.hasDecryptedRowResolver()).toBe(false)
	})
})

