import { describe, it, expect } from 'vitest'
import {
	normalizeFilterValue,
	foldAscii
} from '../../services/utils/normalization'
import {
	compareEqual,
	compareIn,
	compareContains,
	applyOperator,
	evaluateFilter,
	filterData,
	useFilterLogic
} from '../../services/utils/filterLogic'
import { CSearchIndex, normalizeIndexTerm } from '../../services/EncryptionProvider/CSearchIndex'
import { CKeyManager } from '../../services/EncryptionProvider/CKeyManager'
import { rewriteEncryptedFilters } from '../../services/EncryptionProvider/rewriteEncryptedFilters'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'
import { EDataFilterOperator } from '../../services/types'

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

	describe('4. BUG-056: Multi-Alphabet Normalization & Extended Latin ASCII Folding', () => {
		it('normalizes Turkish capital dotted İ to i by default without explicit locale', () => {
			// In standard ECMAScript, 'İstanbul'.toLowerCase() produces 'i\u0307stanbul'
			// Our default normalizeFilterValue strips stray \u0307 combining dot above
			expect(normalizeFilterValue('İstanbul')).toBe('istanbul')
			expect(normalizeFilterValue('istanbul')).toBe('istanbul')
			expect(normalizeFilterValue('İstanbul')).toBe(normalizeFilterValue('istanbul'))
		})

		it('normalizes Greek final sigma (ς) to medial sigma (σ)', () => {
			// Word-final 'Σ' lowercases to 'ς' (U+03C2), medial 'Σ' lowercases to 'σ' (U+03C3)
			expect(normalizeFilterValue('ΟΔΥΣ')).toBe('οδυσ')
			expect(normalizeFilterValue('οδυς')).toBe('οδυσ')
			// Both match identical representation with medial sigma
			expect(normalizeFilterValue('ΟΔΥΣ')).toBe(normalizeFilterValue('οδυσ'))

			// Substring check works across word positions
			const prefix = normalizeFilterValue('ΟΔΥΣ')
			const fullName = normalizeFilterValue('ΟΔΥΣΣΕΑΣ')
			expect(fullName.includes(prefix)).toBe(true)
		})

		it('folds Extended Latin non-decomposable characters across alphabets (asciiFold: true)', () => {
			const foldOpts = { asciiFold: true }

			// Turkish
			expect(normalizeFilterValue('Çelik', foldOpts)).toBe('celik')
			expect(normalizeFilterValue('Celik', foldOpts)).toBe('celik')
			expect(normalizeFilterValue('Çelik', foldOpts)).toBe(normalizeFilterValue('Celik', foldOpts))

			// Polish (Ł/ł -> l, ó -> o, ź -> z)
			expect(normalizeFilterValue('Łódź', foldOpts)).toBe('lodz')
			expect(normalizeFilterValue('lodz', foldOpts)).toBe('lodz')
			expect(normalizeFilterValue('Łódź', foldOpts)).toBe(normalizeFilterValue('lodz', foldOpts))

			// German (ß / ẞ -> ss)
			expect(normalizeFilterValue('Straße', foldOpts)).toBe('strasse')
			expect(normalizeFilterValue('STRASSE', foldOpts)).toBe('strasse')
			expect(normalizeFilterValue('Straße', foldOpts)).toBe(normalizeFilterValue('STRASSE', foldOpts))

			// Nordic (Ø/ø -> o, Æ/æ -> ae, Þ/þ -> th, Ð/ð -> d)
			expect(normalizeFilterValue('Øresund', foldOpts)).toBe('oresund')
			expect(normalizeFilterValue('Ærø', foldOpts)).toBe('aero')
			expect(normalizeFilterValue('Þingvellir', foldOpts)).toBe('thingvellir')
			expect(normalizeFilterValue('Eyðun', foldOpts)).toBe('eydun')

			// Croatian / Vietnamese (Đ/đ -> d)
			expect(normalizeFilterValue('Đà Nẵng', foldOpts)).toBe('da nang')

			// French ligature (Œ/œ -> oe)
			expect(normalizeFilterValue('Cœur', foldOpts)).toBe('coeur')
			expect(normalizeFilterValue('cœur', foldOpts)).toBe('coeur')

			// Azerbaijani (Ə/ə -> e)
			expect(normalizeFilterValue('Əli', foldOpts)).toBe('eli')
			expect(normalizeFilterValue('əli', foldOpts)).toBe('eli')

			// Cyrillic base letter preservation: 'Й' / 'й' (Short I) must NOT be decomposed/corrupted to 'и'
			expect(normalizeFilterValue('Йошкар-Ола', foldOpts)).toBe('йошкар-ола')
			expect(normalizeFilterValue('чай', foldOpts)).toBe('чай')
		})
	})

	describe('5. BUG-056: Pluggable normalizer Hook in INormalizeOptions', () => {
		it('invokes custom normalizer callback after baseline normalization', () => {
			// Custom normalizer unifying Arabic/Persian Keheh and Yeh
			const arabicNormalizer = (val: string) => {
				return val
					.replace(/ك/g, 'ک')
					.replace(/ي/g, 'ی')
			}

			const customOpts = { normalizer: arabicNormalizer }
			expect(normalizeFilterValue('بانك', customOpts)).toBe('بانک')
			expect(normalizeFilterValue('دبي', customOpts)).toBe('دبی')
			expect(normalizeFilterValue('بانك', customOpts)).toBe(normalizeFilterValue('بانک', customOpts))
		})

		it('applies custom normalizer in CSearchIndex and filterData', async () => {
			const customNormalizer = (val: string) => val.replace(/[-_]/g, '')
			const index = new CSearchIndex(hmacSecret, ['code'], { normalizer: customNormalizer })

			const rows = [
				{ id: 1, code: 'ABC-123' },
				{ id: 2, code: 'XYZ_789' }
			]
			await index.indexRows(rows)

			const filter = {
				operator: EDataFilterOperator.Equal,
				field: { code: 'abc123' },
				active: true
			}

			const evalEncrypted = await index.createFilterEvaluator(filter)
			const results = rows.filter(r => evalEncrypted!(r))
			expect(results.map(r => r.id)).toEqual([1])
		})
	})

	describe('6. BUG-056: Forwarding INormalizeOptions in DataProviders & CSearchIndex', () => {
		it('forwards locale and asciiFold through CFlatClientDataProvider and verifyDecryptedRows', async () => {
			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				encryption: {
					enabled: true,
					key: 'test-data-aes-key-for-cflat-provider',
					searchIndex: true,
					hmacKey: 'test-hmac-key-flat-client-provider-12345',
					fields: ['city'],
					asciiFold: true
				}
			})

			const rows = [
				{ id: 1, name: 'Ahmet', city: 'İstanbul' },
				{ id: 2, name: 'Hans', city: 'München' }
			]

			await provider.setData(rows)

			// Filtering for ASCII 'istanbul' should match 'İstanbul' because asciiFold: true is forwarded
			provider.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { city: 'istanbul' },
				active: true
			})

			await provider.loadPageData()
			expect(provider.pageData.map(r => r.id)).toEqual([1])
		})

		it('passes searchIndex options to evaluateFilter in verifyDecryptedRows', () => {
			const index = new CSearchIndex(hmacSecret, ['name'], { asciiFold: true })
			const filter = {
				operator: EDataFilterOperator.Equal,
				field: { name: 'celik' },
				active: true
			}

			const candidates = [
				{ id: 1, name: 'Çelik' },
				{ id: 2, name: 'Demir' }
			]

			const verified = index.verifyDecryptedRows(candidates, filter)
			expect(verified.map(r => r.id)).toEqual([1])
		})
	})

	describe('7. BUG-056: CSearchIndex Scalar In / NotIn Semantics (Whitelist Empty vs Non-Empty)', () => {
		it('handles scalar string In identically whether indexedFields is populated or empty', async () => {
			const rows = [
				{ id: 1, title: 'Senior Software Engineer' },
				{ id: 2, title: 'Product Manager' },
				{ id: 3, title: 'Junior Software Developer' }
			]

			// Non-empty whitelist
			const populatedIndex = new CSearchIndex(hmacSecret, ['title'])
			await populatedIndex.indexRows(rows)

			// Empty whitelist
			const emptyIndex = new CSearchIndex(hmacSecret, [])
			await emptyIndex.indexRows(rows)

			// Scalar string In -> substring search for 'Software'
			const filterIn = {
				operator: EDataFilterOperator.In,
				field: { title: 'Software' },
				active: true
			}

			const evalPopulated = await populatedIndex.createFilterEvaluator(filterIn)
			const resPopulated = rows.filter(r => evalPopulated!(r))

			const evalEmpty = await emptyIndex.createFilterEvaluator(filterIn)
			const resEmpty = rows.filter(r => evalEmpty!(r))

			expect(resPopulated.map(r => r.id)).toEqual([1, 3])
			expect(resEmpty.map(r => r.id)).toEqual([1, 3])
			expect(resEmpty).toEqual(resPopulated)
		})

		it('handles scalar string NotIn identically whether indexedFields is populated or empty', async () => {
			const rows = [
				{ id: 1, title: 'Senior Software Engineer' },
				{ id: 2, title: 'Product Manager' },
				{ id: 3, title: 'Junior Software Developer' }
			]

			const populatedIndex = new CSearchIndex(hmacSecret, ['title'])
			await populatedIndex.indexRows(rows)

			const emptyIndex = new CSearchIndex(hmacSecret, [])
			await emptyIndex.indexRows(rows)

			// Scalar string NotIn -> substring exclusion for 'Software'
			const filterNotIn = {
				operator: EDataFilterOperator.NotIn,
				field: { title: 'Software' },
				active: true
			}

			const evalPopulated = await populatedIndex.createFilterEvaluator(filterNotIn)
			const resPopulated = rows.filter(r => evalPopulated!(r))

			const evalEmpty = await emptyIndex.createFilterEvaluator(filterNotIn)
			const resEmpty = rows.filter(r => evalEmpty!(r))

			expect(resPopulated.map(r => r.id)).toEqual([2])
			expect(resEmpty.map(r => r.id)).toEqual([2])
			expect(resEmpty).toEqual(resPopulated)
		})
	})

	describe('8. BUG-056: rewriteEncryptedFilters Scalar In / NotIn Operator Semantics', () => {
		it('rewrites scalar string In to trigram containment when trigramFields is configured', async () => {
			const cryptoHmacKey = await CKeyManager.deriveBlindIndexHmacKey(hmacSecret)
			const keyring = {
				activeKid: 'k1',
				keys: {
					k1: { key: cryptoHmacKey, status: 'active' as const }
				}
			}

			const filter = {
				operator: EDataFilterOperator.In,
				field: { name: 'Software' },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				trigramFields: {
					name: { column: 'name_trigrams', keyring }
				}
			})

			expect((rewritten.filters as any).operator).toBe(EDataFilterOperator.Contains)
			expect((rewritten.filters as any).field.name_trigrams).toBeDefined()
			expect(Array.isArray((rewritten.filters as any).field.name_trigrams)).toBe(true)
		})

		it('throws ERR_BIDX_UNSUPPORTED_OPERATOR when scalar string In is used on blindIndexFields without trigrams', async () => {
			const cryptoHmacKey = await CKeyManager.deriveBlindIndexHmacKey(hmacSecret)
			const keyring = {
				activeKid: 'k1',
				keys: {
					k1: { key: cryptoHmacKey, status: 'active' as const }
				}
			}

			const filter = {
				operator: EDataFilterOperator.In,
				field: { email: 'alice' },
				active: true
			}

			await expect(rewriteEncryptedFilters(filter, {
				blindIndexFields: {
					email: { column: 'email_bidx', keyring }
				}
			})).rejects.toThrow('ERR_BIDX_UNSUPPORTED_OPERATOR')
		})

		it('rewrites array In on blindIndexFields to exact equality blind-index tokens', async () => {
			const cryptoHmacKey = await CKeyManager.deriveBlindIndexHmacKey(hmacSecret)
			const keyring = {
				activeKid: 'k1',
				keys: {
					k1: { key: cryptoHmacKey, status: 'active' as const }
				}
			}

			const filter = {
				operator: EDataFilterOperator.In,
				field: { email: ['alice@example.com', 'bob@example.com'] },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: {
					email: { column: 'email_bidx', keyring }
				}
			})

			expect((rewritten.filters as any).operator).toBe(EDataFilterOperator.In)
			expect((rewritten.filters as any).field.email_bidx).toBeDefined()
			expect((rewritten.filters as any).field.email_bidx.length).toBe(2)
		})
	})
})
