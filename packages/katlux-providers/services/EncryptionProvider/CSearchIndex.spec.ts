import { describe, it, expect } from 'vitest'
import {
	CSearchIndex,
	normalizeIndexTerm,
	extractTrigrams
} from './CSearchIndex'
import { EDataFilterOperator } from '../types'

describe('CSearchIndex Unit Tests (Blind Index & Bloom Trigram Search)', () => {
	const hmacSecret = 'blind-index-hmac-secret-key-32b!'

	it('normalizes terms deterministically (lowercased, trimmed, NFKC)', () => {
		expect(normalizeIndexTerm('  Alice  ')).toBe('alice')
		expect(normalizeIndexTerm('ÉLÉPHANT')).toBe('éléphant')
		expect(normalizeIndexTerm(null)).toBe('')
		expect(normalizeIndexTerm(undefined)).toBe('')
	})

	it('extracts trigrams correctly', () => {
		const tri = extractTrigrams('Hello')
		expect(tri).toEqual(['hel', 'ell', 'llo'])

		const shortTri = extractTrigrams('Hi')
		expect(shortTri).toEqual(['hi'])
	})

	it('produces identical deterministic HMAC tokens for identical plaintext inputs', async () => {
		const index = new CSearchIndex(hmacSecret, ['name'])
		const tok1 = await index.computeToken('Confidential Patient Name')
		const tok2 = await index.computeToken('  confidential patient name  ')
		expect(tok1).toBe(tok2)
		expect(typeof tok1).toBe('string')
		expect(tok1.length).toBe(64) // SHA-256 hex string
	})

	it('indexes row and evaluates exact match (==, !=)', async () => {
		const index = new CSearchIndex(hmacSecret, ['username', 'ssn'])
		const row = { id: 10, username: 'charlie_brown', ssn: '123-45-6789' }

		await index.indexRow(row)

		const match = await index.evaluateField(EDataFilterOperator.Equal, row, 'username', 'charlie_brown')
		expect(match).toBe(true)

		const mismatch = await index.evaluateField(EDataFilterOperator.Equal, row, 'username', 'snoopy')
		expect(mismatch).toBe(false)

		const notEqual = await index.evaluateField(EDataFilterOperator.NotEqual, row, 'username', 'snoopy')
		expect(notEqual).toBe(true)
	})

	it('evaluates substring search using trigram sets (In, NotIn)', async () => {
		const index = new CSearchIndex(hmacSecret, ['bio'])
		const row = { id: 1, bio: 'Quantum Computing Researcher at MIT' }

		await index.indexRow(row)

		const matchSub = await index.evaluateField(EDataFilterOperator.In, row, 'bio', 'Computing')
		expect(matchSub).toBe(true)

		const matchPartial = await index.evaluateField(EDataFilterOperator.In, row, 'bio', 'Searcher')
		expect(matchPartial).toBe(true)

		const noMatch = await index.evaluateField(EDataFilterOperator.In, row, 'bio', 'Astrophysics')
		expect(noMatch).toBe(false)
	})

	it('compiles synchronous filter evaluators for compound AND / OR queries', async () => {
		const index = new CSearchIndex(hmacSecret, ['department', 'clearance'])
		const rowA = { id: 1, department: 'Defense', clearance: 'TopSecret' }
		const rowB = { id: 2, department: 'Defense', clearance: 'Confidential' }
		const rowC = { id: 3, department: 'Logistics', clearance: 'TopSecret' }

		await index.indexRows([rowA, rowB, rowC])

		// Compound filter: department == 'Defense' AND clearance == 'TopSecret'
		const filter = {
			operator: EDataFilterOperator.And,
			field: [
				{ operator: EDataFilterOperator.Equal, field: { department: 'Defense' }, active: true },
				{ operator: EDataFilterOperator.Equal, field: { clearance: 'TopSecret' }, active: true }
			],
			active: true
		}

		const evaluator = await index.createFilterEvaluator(filter as any)
		expect(evaluator).not.toBeNull()

		expect(evaluator!(rowA)).toBe(true)
		expect(evaluator!(rowB)).toBe(false)
		expect(evaluator!(rowC)).toBe(false)
	})

	it('supports dynamic asynchronous function key providers (ARCH-2)', async () => {
		const dynamicKeyFn = async () => 'async-retrieved-hmac-key-material!'
		const index = new CSearchIndex(dynamicKeyFn, ['username'])
		const row = { id: 1, username: 'cyber_operative' }

		await index.indexRow(row)

		const match = await index.evaluateField(EDataFilterOperator.Equal, row, 'username', 'cyber_operative')
		expect(match).toBe(true)

		const mismatch = await index.evaluateField(EDataFilterOperator.Equal, row, 'username', 'other_user')
		expect(mismatch).toBe(false)
	})

	it('handles indexRows without crashing when row indexing succeeds (MINOR-3)', async () => {
		const index = new CSearchIndex(hmacSecret, ['name'])
		const rows = [{ id: 1, name: 'Valid User' }, null, { id: 2, name: 'Another User' }]
		await expect(index.indexRows(rows as any)).resolves.not.toThrow()
	})

	it('evaluates fields when fields whitelist is empty (all fields indexed by default)', async () => {
		const index = new CSearchIndex(hmacSecret, [])
		const row = { id: 100, tag: 'secure_enclave', category: 'crypto' }

		await index.indexRow(row)

		const filter = {
			operator: EDataFilterOperator.Equal,
			field: { tag: 'secure_enclave' },
			active: true
		}
		const evaluator = await index.createFilterEvaluator(filter as any)
		expect(evaluator).not.toBeNull()
		expect(evaluator!(row)).toBe(true)

		const filterMismatch = {
			operator: EDataFilterOperator.Equal,
			field: { tag: 'open_enclave' },
			active: true
		}
		const evaluatorMismatch = await index.createFilterEvaluator(filterMismatch as any)
		expect(evaluatorMismatch!(row)).toBe(false)
	})
})
