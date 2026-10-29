import { describe, it, expect } from 'vitest'
import {
	normalizeFilterValue,
	foldAscii
} from './normalization'
import {
	compareEqual,
	compareIn,
	compareContains,
	applyOperator,
	evaluateFilter,
	filterData,
	useFilterLogic
} from './filterLogic'
import { CSearchIndex, normalizeIndexTerm } from '../EncryptionProvider/CSearchIndex'
import { CKeyManager } from '../EncryptionProvider/CKeyManager'
import { EDataFilterOperator } from '../types'

describe('BUG-033: Turkish Locale and Unicode Normalization Parity', () => {
	const hmacSecret = 'test-hmac-secret-32-chars-long-123456'

	describe('1. Shared Normalization Primitive Parity', () => {
		it('produces identical normalized terms across normalizeFilterValue and normalizeIndexTerm', () => {
			const testCases = [
				'  İstanbul  ',
				'ISPARTA',
				'Çelik',
				'  hello world  \t\n',
				'ﬁle', // ligature
				'café',
				'Straße',
				'123-456-789',
				null,
				undefined,
				''
			]

			for (const input of testCases) {
				const filterNorm = normalizeFilterValue(input)
				const indexNorm = normalizeIndexTerm(input)
				expect(filterNorm).toBe(indexNorm)
			}
		})

		it('applies Unicode NFKC decomposition and trims whitespace consistently', () => {
			// Ligature 'ﬁ' (U+FB01) decomposes to 'fi' under NFKC
			expect(normalizeFilterValue('  ﬁle  ')).toBe('file')
			expect(normalizeIndexTerm('  ﬁle  ')).toBe('file')

			// Non-breaking space \u00A0 is trimmed
			expect(normalizeFilterValue('\u00A0hello\u00A0')).toBe('hello')
			expect(normalizeIndexTerm('\u00A0hello\u00A0')).toBe('hello')
		})

		it('supports Turkish locale (locale: "tr") for dotted and dotless I', () => {
			const trOpts = { locale: 'tr' }

			// In Turkish:
			// Capital 'İ' (with dot) lowercases to 'i'
			expect(normalizeFilterValue('İstanbul', trOpts)).toBe('istanbul')
			expect(normalizeIndexTerm('İstanbul', trOpts)).toBe('istanbul')
			expect(normalizeFilterValue('İstanbul', trOpts)).toBe(normalizeFilterValue('istanbul', trOpts))

			// Capital 'I' (without dot) lowercases to 'ı' (dotless i)
			expect(normalizeFilterValue('ISPARTA', trOpts)).toBe('ısparta')
			expect(normalizeIndexTerm('ISPARTA', trOpts)).toBe('ısparta')
			expect(normalizeFilterValue('ISPARTA', trOpts)).toBe(normalizeFilterValue('ısparta', trOpts))

			// 'Çelik' in Turkish lowercase
			expect(normalizeFilterValue('ÇELİK', trOpts)).toBe('çelik')
			expect(normalizeFilterValue('Çelik', trOpts)).toBe('çelik')
		})

		it('supports deterministic ASCII folding (asciiFold: true)', () => {
			const foldOpts = { asciiFold: true }

			// Turkish special characters folded to ASCII
			expect(foldAscii('İstanbul')).toBe('istanbul')
			expect(foldAscii('ISPARTA')).toBe('isparta')
			expect(foldAscii('ısparta')).toBe('isparta')
			expect(foldAscii('Çelik')).toBe('celik')
			expect(foldAscii('Şener')).toBe('sener')
			expect(foldAscii('Özlem')).toBe('ozlem')
			expect(foldAscii('Gül')).toBe('gul')
			expect(foldAscii('Ağaoğlu')).toBe('agaoglu')

			// Accented european characters
			expect(foldAscii('café')).toBe('cafe')
			expect(foldAscii('Crème Brûlée')).toBe('creme brulee')

			// Verify normalizeFilterValue and normalizeIndexTerm both produce the same folded text
			expect(normalizeFilterValue('Çelik', foldOpts)).toBe('celik')
			expect(normalizeIndexTerm('Çelik', foldOpts)).toBe('celik')
			expect(normalizeFilterValue('Çelik', foldOpts)).toBe(normalizeFilterValue('Celik', foldOpts))
		})
	})

	describe('2. Operator Semantics Alignment (In as set membership, Contains/Like as substring)', () => {
		const dataset = [
			{ id: 1, name: 'Alice Smith', tag: 'admin', city: 'İstanbul' },
			{ id: 2, name: 'Bob Jones', tag: 'editor', city: 'Isparta' },
			{ id: 3, name: 'Çelik Berk', tag: 'user', city: 'Ankara' },
			{ id: 4, name: 'Ali Veli', tag: 'guest', city: 'İzmir' }
		]

		it('supports "in" operator for set membership when array of candidates is provided', () => {
			// Scalar match against array of candidates
			const filterIn = {
				operator: EDataFilterOperator.In,
				field: { name: ['Alice Smith', 'Çelik Berk'] },
				active: true
			}
			const { results } = filterData(dataset, filterIn)
			expect(results.map(r => r.id)).toEqual([1, 3])
		})

		it('supports "in" operator for substring matching when string needle is provided', () => {
			// Substring "li" matches Alice (1), Çelik (3), Ali (4)
			const filterInString = {
				operator: EDataFilterOperator.In,
				field: { name: 'li' },
				active: true
			}
			const { results } = filterData(dataset, filterInString)
			expect(results.map(r => r.id)).toEqual([1, 3, 4])
		})

		it('standardizes "nin" operator strictly as negated set membership', () => {
			const filterNotIn = {
				operator: EDataFilterOperator.NotIn,
				field: { tag: ['admin', 'guest'] },
				active: true
			}
			const { results } = filterData(dataset, filterNotIn)
			expect(results.map(r => r.id)).toEqual([2, 3])
		})

		it('supports "contains" / "like" aliases for substring searching', () => {
			// Substring "li" matches Alice (1), Çelik (3), Ali (4)
			const filterContains = {
				operator: 'contains' as any,
				field: { name: 'li' },
				active: true
			}
			const { results } = filterData(dataset, filterContains)
			expect(results.map(r => r.id)).toEqual([1, 3, 4])

			// "like" operator behaves identically for substring matching
			const filterLike = {
				operator: 'like' as any,
				field: { name: 'li' },
				active: true
			}
			const { results: likeResults } = filterData(dataset, filterLike)
			expect(likeResults.map(r => r.id)).toEqual([1, 3, 4])
		})
	})

	describe('3. Plain vs Encrypted Search Parity with Turkish & Unicode Strings', () => {
		it('matches identical rows between in-memory filterData and encrypted CSearchIndex (Turkish Locale)', async () => {
			const trOpts = { locale: 'tr' }
			const index = new CSearchIndex(hmacSecret, ['name', 'city'], trOpts)

			const rows = [
				{ id: 1, name: 'Ahmet Çelik', city: 'İstanbul' },
				{ id: 2, name: 'İsmail Yılmaz', city: 'ISPARTA' },
				{ id: 3, name: 'Celik Demirel', city: 'Ankara' }
			]

			await index.indexRows(rows)

			// Query 1: Equality search for 'istanbul' (lowercase dotted i) against 'İstanbul' (capital dotted İ)
			const istanbulFilter = {
				operator: EDataFilterOperator.Equal,
				field: { city: 'istanbul' },
				active: true
			}
			const { results: plainResults1 } = filterData(rows, istanbulFilter, { normalizeOptions: trOpts })
			const evalEncrypted1 = await index.createFilterEvaluator(istanbulFilter)
			const encResults1 = rows.filter(r => evalEncrypted1!(r))

			expect(plainResults1.map(r => r.id)).toEqual([1])
			expect(encResults1.map(r => r.id)).toEqual([1])

			// Query 2: Equality search for 'ısparta' (dotless i) against 'ISPARTA' (capital dotless I)
			const ispartaFilter = {
				operator: EDataFilterOperator.Equal,
				field: { city: 'ısparta' },
				active: true
			}
			const { results: plainResults2 } = filterData(rows, ispartaFilter, { normalizeOptions: trOpts })
			const evalEncrypted2 = await index.createFilterEvaluator(ispartaFilter)
			const encResults2 = rows.filter(r => evalEncrypted2!(r))

			expect(plainResults2.map(r => r.id)).toEqual([2])
			expect(encResults2.map(r => r.id)).toEqual([2])

			// Query 3: Set membership (In) with multiple Turkish terms
			const inFilter = {
				operator: EDataFilterOperator.In,
				field: { city: ['istanbul', 'ankara'] },
				active: true
			}
			const { results: plainInResults } = filterData(rows, inFilter, { normalizeOptions: trOpts })
			const evalInEncrypted = await index.createFilterEvaluator(inFilter)
			const encInResults = rows.filter(r => evalInEncrypted!(r))

			expect(plainInResults.map(r => r.id)).toEqual([1, 3])
			expect(encInResults.map(r => r.id)).toEqual([1, 3])
		})

		it('matches identical rows between in-memory and encrypted search with ASCII folding', async () => {
			const foldOpts = { asciiFold: true }
			const index = new CSearchIndex(hmacSecret, ['name', 'city'], foldOpts)

			const rows = [
				{ id: 1, name: 'Ahmet Çelik', city: 'İstanbul' },
				{ id: 2, name: 'Mehmet Celik', city: 'Izmir' },
				{ id: 3, name: 'Ayşe Şener', city: 'Isparta' }
			]

			await index.indexRows(rows)

			// Querying 'celik' without cedilla matches BOTH 'Çelik' and 'Celik'
			const celikFilter = {
				operator: EDataFilterOperator.Equal,
				field: { name: 'Ahmet celik' },
				active: true
			}
			const { results: plainCelik } = filterData(rows, celikFilter, { normalizeOptions: foldOpts })
			const evalCelik = await index.createFilterEvaluator(celikFilter)
			const encCelik = rows.filter(r => evalCelik!(r))

			expect(plainCelik.map(r => r.id)).toEqual([1])
			expect(encCelik.map(r => r.id)).toEqual([1])

			// Substring search with In across accented Turkish chars
			const inSubstringFilter = {
				operator: EDataFilterOperator.In,
				field: { name: 'sener' }, // ASCII search for 'Şener'
				active: true
			}
			const { results: plainContains } = filterData(rows, inSubstringFilter, { normalizeOptions: foldOpts })
			const evalContains = await index.createFilterEvaluator(inSubstringFilter)
			const encContains = rows.filter(r => evalContains!(r))

			expect(plainContains.map(r => r.id)).toEqual([3])
			expect(encContains.map(r => r.id)).toEqual([3])
		})

		it('guarantees identical blind index HMAC tokens via CKeyManager and CSearchIndex', async () => {
			const key = await CKeyManager.deriveBlindIndexHmacKey(hmacSecret)
			const searchIndex = new CSearchIndex(hmacSecret, ['text'], { locale: 'tr' })

			const testTerms = [
				'İstanbul',
				'istanbul',
				'ISPARTA',
				'ısparta',
				'ÇELİK',
				'çelik'
			]

			for (const term of testTerms) {
				const tokenKeyMgr = await CKeyManager.computeBlindIndex(term, key, { locale: 'tr' })
				const tokenSearchIndex = await searchIndex.computeToken(term)
				expect(tokenKeyMgr).toBe(tokenSearchIndex)
			}
		})
	})
})
