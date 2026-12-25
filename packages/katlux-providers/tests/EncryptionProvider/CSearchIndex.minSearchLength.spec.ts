import { describe, it, expect, beforeAll } from 'vitest'
import { CSearchIndex, extractTrigrams } from '#providers/EncryptionProvider/CSearchIndex'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { rewriteEncryptedFilters } from '#providers/EncryptionProvider/rewriteEncryptedFilters'
import { prepareOutboundFilter } from '#providers/DataProvider/outboundFilter'
import { shouldPostVerifyServerFilter } from '#providers/DataProvider/candidateVerification'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator, type IBlindIndexKeyring } from '#providers/types'

describe('CSearchIndex', () => {
	const hmacSecret = 'min-search-length-hmac-secret-32b!'
	const encKey = 'min-search-length-aes-enc-key-32b!'
	let keyring: IBlindIndexKeyring

	beforeAll(async () => {
		const key = await CKeyManager.deriveBlindIndexHmacKey(hmacSecret, { kdfIterations: 1000 })
		keyring = {
			activeKid: 'k1',
			keys: {
				k1: { key, status: 'active' }
			}
		}
	})

	describe('post-normalization minSearchLength enforcement on index build (extractTrigrams)', () => {
		it('normalizes whitespace, full-width forms, ligatures, Turkish i, ASCII fold, and custom normalizers before slicing trigrams', () => {
			// Leading/trailing ASCII, NBSP, and full-width whitespace
			expect(extractTrigrams('   ')).toEqual([])
			expect(extractTrigrams('\u00A0\u3000\u00A0')).toEqual([])
			expect(extractTrigrams('  ab  ')).toEqual(['ab'])
			expect(extractTrigrams('  abc  ')).toEqual(['abc'])
			expect(extractTrigrams('\u3000ＡＢＣ\u3000')).toEqual(['abc'])

			// NFKC ligature expansion: 1 raw char -> 3 normalized chars -> 1 trigram
			expect(extractTrigrams('\uFB03')).toEqual(['ffi'])
			expect(extractTrigrams('\uFB01')).toEqual(['fi'])
			expect(extractTrigrams('\uFB01x')).toEqual(['fix'])
			expect(extractTrigrams('\u2121')).toEqual(['tel'])

			// Turkish dotted/dotless i contraction & locale folding
			expect(extractTrigrams('\u0130\u0307a')).toEqual(['ia'])
			expect(extractTrigrams('Işık', { locale: 'tr' })).toEqual(['ışı', 'şık'])
			expect(extractTrigrams('Işık', { asciiFold: true })).toEqual(['isi', 'sik'])

			// ASCII fold expansion & contraction
			expect(extractTrigrams('aß', { asciiFold: true })).toEqual(['ass'])
			expect(extractTrigrams('Straße', { asciiFold: true })).toContain('ass')
			expect(extractTrigrams('a\u0300\u0301', { asciiFold: true })).toEqual(['a'])

			// Custom normalizer expansion & contraction
			const stripPunct = (s: string) => s.replace(/[^a-z0-9]/g, '')
			expect(extractTrigrams('a-b', { normalizer: stripPunct })).toEqual(['ab'])
			expect(extractTrigrams('a-b-c', { normalizer: stripPunct })).toEqual(['abc'])
			const expandAmp = (s: string) => s.replace(/&/g, 'and')
			expect(extractTrigrams('&', { normalizer: expandAmp })).toEqual(['and'])
		})
	})

	describe('post-normalization minSearchLength enforcement on query rewrite (rewriteEncryptedFilters & prepareOutboundFilter)', () => {
		it('rejects whitespace-padded and full-width-space queries that normalize below 3 chars, and accepts exactly 3 normalized chars', async () => {
			for (const shortQuery of ['  ab  ', '\u00A0ab\u00A0', '\u3000ab\u3000', '     ', '  ＡＢ  ']) {
				await expect(
					rewriteEncryptedFilters(
						{ operator: EDataFilterOperator.Contains, field: { name: shortQuery }, active: true },
						{ trigramFields: { name: { keyring, column: 'name_trigrams' } } }
					)
				).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT/)
			}

			for (const exactThreeQuery of ['abc', '  abc  ', '\u00A0abc\u00A0', '\u3000ＡＢＣ\u3000', 'ＡＢＣ']) {
				const rewritten = await rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: exactThreeQuery }, active: true },
					{ trigramFields: { name: { keyring, column: 'name_trigrams' } } }
				)
				const expected = await CKeyManager.computeWriteBlindIndex('abc', keyring, { field: 'name', type: 'tri' })
				expect((rewritten.filters as any).field.name_trigrams).toEqual([expected])
			}
		})

		it('handles Unicode contraction/expansion (Turkish i, ligatures, full-width, ASCII fold) at and below 3 chars', async () => {
			// Contractions below 3 -> reject
			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: '\u0130a' }, active: true },
					{ locale: 'tr', trigramFields: { name: { keyring, column: 'name_trigrams' } } }
				)
			).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT/)

			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: '\u0130\u0307a' }, active: true },
					{ locale: 'tr', trigramFields: { name: { keyring, column: 'name_trigrams' } } }
				)
			).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT/)

			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: '\uFB01' }, active: true },
					{ trigramFields: { name: { keyring, column: 'name_trigrams' } } }
				)
			).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT/)

			// Expansions to exactly 3 -> accept
			const trExact = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Contains, field: { name: '  Işı  ' }, active: true },
				{ locale: 'tr', trigramFields: { name: { keyring, column: 'name_trigrams' } } }
			)
			const expectedTrTok = await CKeyManager.computeWriteBlindIndex('ışı', keyring, {
				locale: 'tr',
				field: 'name',
				type: 'tri'
			})
			expect((trExact.filters as any).field.name_trigrams).toEqual([expectedTrTok])

			const ligatureExact = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Contains, field: { name: ' \uFB01x ' }, active: true },
				{ trigramFields: { name: { keyring, column: 'name_trigrams' } } }
			)
			const expectedFixTok = await CKeyManager.computeWriteBlindIndex('fix', keyring, { field: 'name', type: 'tri' })
			expect((ligatureExact.filters as any).field.name_trigrams).toEqual([expectedFixTok])

			const asciiFoldExact = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Contains, field: { name: '  aß  ' }, active: true },
				{ asciiFold: true, trigramFields: { name: { keyring, column: 'name_trigrams' } } }
			)
			const expectedAssTok = await CKeyManager.computeWriteBlindIndex('ass', keyring, {
				asciiFold: true,
				field: 'name',
				type: 'tri'
			})
			expect((asciiFoldExact.filters as any).field.name_trigrams).toEqual([expectedAssTok])
		})

		it('enforces custom minSearchLength > 3 and clamps configured values < 3 to the 3-character trigram floor', async () => {
			// Custom minSearchLength: 4 rejects 3 normalized chars (even when padded to 7 raw chars)
			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: '  abc  ' }, active: true },
					{ minSearchLength: 4, trigramFields: { name: { keyring, column: 'name_trigrams' } } }
				)
			).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT.*at least 4 characters after normalization/)

			// Custom minSearchLength: 4 accepts 4 normalized chars (including NFKC expansion 'ﬃx' -> 'ffix')
			const ok4 = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Contains, field: { name: '\uFB03x' }, active: true },
				{ minSearchLength: 4, trigramFields: { name: { keyring, column: 'name_trigrams' } } }
			)
			expect((ok4.filters as any).field.name_trigrams).toHaveLength(2) // 'ffi', 'fix'

			// Values < 3 clamp to floor 3 so 2-char queries are still rejected
			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: 'ab' }, active: true },
					{ minSearchLength: 2, trigramFields: { name: { keyring, column: 'name_trigrams' } } }
				)
			).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT.*at least 3 characters after normalization/)

			// prepareOutboundFilter forwards encryption.minSearchLength to rewriteEncryptedFilters
			const outboundEnc = {
				enabled: true,
				key: encKey,
				hmacKey: hmacSecret,
				kdfIterations: 1000,
				fields: ['name'],
				trigramFields: ['name'],
				minSearchLength: 4
			}
			await expect(
				prepareOutboundFilter(
					{ operator: EDataFilterOperator.Contains, field: { name: 'abc' }, active: true },
					outboundEnc
				)
			).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT.*at least 4 characters/)

			const outboundOk = await prepareOutboundFilter(
				{ operator: EDataFilterOperator.Contains, field: { name: '  abcd  ' }, active: true },
				outboundEnc
			)
			expect((outboundOk.field as any).name_trigrams).toHaveLength(2)
		})
	})

	describe('post-normalization minSearchLength enforcement on client search (CSearchIndex & CFlatClientDataProvider)', () => {
		it('evaluates CSearchIndex.evaluateField and createFilterEvaluator using normalized length for whitespace, full-width, ligatures, Turkish, and ASCII fold', async () => {
			const idxDefault = new CSearchIndex(hmacSecret, ['name'], { kdfIterations: 1000 })
			const rowOffice = { id: 1, name: { __encrypted: true } }
			const rowAlpha = { id: 2, name: { __encrypted: true } }
			await idxDefault.indexRow(rowOffice, { name: 'office' })
			await idxDefault.indexRow(rowAlpha, { name: 'abcdef' })

			// Whitespace-padded short query ('  ab  ' -> 'ab', len 2 < 3): skips trigram pruning -> preserves all rows as candidates (true)
			expect(await idxDefault.evaluateField(EDataFilterOperator.Contains, rowOffice, 'name', '  ab  ')).toBe(true)
			expect(await idxDefault.evaluateField(EDataFilterOperator.Contains, rowAlpha, 'name', '  ab  ')).toBe(true)

			// Full-width space short query ('\u3000ab\u3000' -> 'ab', len 2 < 3): skips trigram pruning
			expect(await idxDefault.evaluateField(EDataFilterOperator.Contains, rowOffice, 'name', '\u3000ab\u3000')).toBe(true)

			// NFKC contraction ('e\u0301a' -> 'éa', len 2 < 3) and Turkish dotted I + combining dot ('\u0130\u0307a' -> 'ia', len 2 < 3): skip trigram pruning
			expect(await idxDefault.evaluateField(EDataFilterOperator.Contains, rowOffice, 'name', 'e\u0301a')).toBe(true)
			expect(await idxDefault.evaluateField(EDataFilterOperator.Contains, rowOffice, 'name', '\u0130\u0307a')).toBe(true)

			// Exactly 3 normalized chars via NFKC ligature ('\uFB03' -> 'ffi'): actively prunes non-matching row!
			expect(await idxDefault.evaluateField(EDataFilterOperator.Contains, rowOffice, 'name', '\uFB03')).toBe(true)
			expect(await idxDefault.evaluateField(EDataFilterOperator.Contains, rowAlpha, 'name', '\uFB03')).toBe(false)

			// Exactly 3 normalized chars via full-width letters ('ＡＢＣ' -> 'abc'): actively prunes non-matching row!
			const fwEval = await idxDefault.createFilterEvaluator({
				operator: EDataFilterOperator.Contains,
				field: { name: '  ＡＢＣ  ' },
				active: true
			})
			expect(fwEval!(rowAlpha)).toBe(true)
			expect(fwEval!(rowOffice)).toBe(false)

			// ASCII fold expansion ('aß' -> 'ass', len 3) & contraction ('a\u0300\u0301' -> 'a', len 1)
			const idxFold = new CSearchIndex(hmacSecret, ['name'], { kdfIterations: 1000, asciiFold: true })
			const rowStrasse = { id: 1, name: { __encrypted: true } }
			const rowBerlin = { id: 2, name: { __encrypted: true } }
			await idxFold.indexRow(rowStrasse, { name: 'Straße' })
			await idxFold.indexRow(rowBerlin, { name: 'Berlin' })

			expect(await idxFold.evaluateField(EDataFilterOperator.Contains, rowStrasse, 'name', 'aß')).toBe(true)
			expect(await idxFold.evaluateField(EDataFilterOperator.Contains, rowBerlin, 'name', 'aß')).toBe(false)
			// Contraction below 3 skips trigram pruning
			expect(await idxFold.evaluateField(EDataFilterOperator.Contains, rowBerlin, 'name', 'a\u0300\u0301')).toBe(true)

			// Turkish locale folding ('Işı' -> 'ışı', len 3 matches 'Işık' and prunes 'İzmir'; '  Iş  ' -> 'ış', len 2 skips pruning)
			const idxTr = new CSearchIndex(hmacSecret, ['name'], { kdfIterations: 1000, locale: 'tr' })
			const rowIsik = { id: 1, name: { __encrypted: true } }
			const rowIzmir = { id: 2, name: { __encrypted: true } }
			await idxTr.indexRow(rowIsik, { name: 'Işık' })
			await idxTr.indexRow(rowIzmir, { name: 'İzmir' })

			expect(await idxTr.evaluateField(EDataFilterOperator.Contains, rowIsik, 'name', '  Işı  ')).toBe(true)
			expect(await idxTr.evaluateField(EDataFilterOperator.Contains, rowIzmir, 'name', '  Işı  ')).toBe(false)
			expect(await idxTr.evaluateField(EDataFilterOperator.Contains, rowIzmir, 'name', '  Iş  ')).toBe(true)
		})

		it('clamps minSearchLength < 3 to 3 for trigram pruning so 2-char queries never drop 4+ char rows, while honoring minSearchLength > 3', async () => {
			// minSearchLength: 2 must NOT try to match 2-char trigram ['al'] against 3-char trigrams ['ali','lic','ice']
			const idxLow = new CSearchIndex(hmacSecret, ['name'], { kdfIterations: 1000, minSearchLength: 2 })
			const rowAlice = { id: 1, name: { __encrypted: true } }
			const rowBob = { id: 2, name: { __encrypted: true } }
			await idxLow.indexRow(rowAlice, { name: 'Alice' })
			await idxLow.indexRow(rowBob, { name: 'Bob' })

			expect(await idxLow.evaluateField(EDataFilterOperator.Contains, rowAlice, 'name', 'al')).toBe(true)
			const lowEval = await idxLow.createFilterEvaluator({
				operator: EDataFilterOperator.Contains,
				field: { name: 'al' },
				active: true
			})
			expect(lowEval!(rowAlice)).toBe(true)

			// minSearchLength: 4 skips trigram pruning for 3-char normalized query ('ali') and prunes for 4-char ('alic')
			const idxHigh = new CSearchIndex(hmacSecret, ['name'], { kdfIterations: 1000, minSearchLength: 4 })
			await idxHigh.indexRow(rowAlice, { name: 'Alice' })
			await idxHigh.indexRow(rowBob, { name: 'Bob' })

			expect(await idxHigh.evaluateField(EDataFilterOperator.Contains, rowBob, 'name', 'ali')).toBe(true)
			expect(await idxHigh.evaluateField(EDataFilterOperator.Contains, rowAlice, 'name', 'alic')).toBe(true)
			expect(await idxHigh.evaluateField(EDataFilterOperator.Contains, rowBob, 'name', 'alic')).toBe(false)
		})

		it('returns exact decrypted results on CFlatClientDataProvider for padded short queries, ligature expansions, and ASCII fold', async () => {
			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: encKey,
					hmacKey: hmacSecret,
					kdfIterations: 1000,
					searchIndex: true,
					asciiFold: true,
					fields: ['name'],
					trigramFields: ['name']
				}
			})

			await provider.setData([
				{ id: 1, name: 'Office Tower' },
				{ id: 2, name: 'Hauptstraße' },
				{ id: 3, name: 'Alice' },
				{ id: 4, name: 'Bob' }
			])

			// Whitespace-padded short query ('  al  ' -> 'al' < 3) defers to post-decryption verification and finds Alice
			await provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: '  al  ' }, active: true }, true)
			expect(provider.pageData.map((r: any) => r.id)).toEqual([3])

			// Ligature expansion ('\uFB03' -> 'ffi' === 3) uses trigram index + verification and finds Office Tower
			await provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: '\uFB03' }, active: true }, true)
			expect(provider.pageData.map((r: any) => r.id)).toEqual([1])

			// ASCII fold expansion ('aß' -> 'ass' === 3) finds Hauptstraße
			await provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'aß' }, active: true }, true)
			expect(provider.pageData.map((r: any) => r.id)).toEqual([2])

			// Full-width contraction/normalization ('  ＡＬ  ' -> 'al' < 3) finds Alice
			await provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: '  ＡＬ  ' }, active: true }, true)
			expect(provider.pageData.map((r: any) => r.id)).toEqual([3])
		})
	})

	describe('post-normalization minSearchLength in shouldPostVerifyServerFilter & requiresPostVerification', () => {
		it('checks normalized length for whitespace, Unicode expansion/contraction, ASCII fold, and custom minSearchLength', () => {
			const enc = {
				enabled: true,
				fields: ['name'],
				blindIndexFields: ['name'],
				asciiFold: true
			}

			// Exact equality with 2 normalized chars (even padded to 6 raw chars) -> requires post-verification
			expect(shouldPostVerifyServerFilter({ operator: EDataFilterOperator.Equal, field: { name: '  ab  ' }, active: true }, enc)).toBe(true)
			expect(shouldPostVerifyServerFilter({ operator: EDataFilterOperator.Equal, field: { name: 'a\u0300\u0301' }, active: true }, enc)).toBe(true)

			// Exact equality expanding to 3 normalized chars ('\uFB03' -> 'ffi', 'aß' -> 'ass', 'ＡＢＣ' -> 'abc') -> does not trip short-query guard
			expect(shouldPostVerifyServerFilter({ operator: EDataFilterOperator.Equal, field: { name: '\uFB03' }, active: true }, enc)).toBe(false)
			expect(shouldPostVerifyServerFilter({ operator: EDataFilterOperator.Equal, field: { name: 'aß' }, active: true }, enc)).toBe(false)
			expect(shouldPostVerifyServerFilter({ operator: EDataFilterOperator.Equal, field: { name: 'ＡＢＣ' }, active: true }, enc)).toBe(false)

			// Custom minSearchLength: 4 trips on 3 normalized chars and clears on 4 normalized chars
			const enc4 = { ...enc, minSearchLength: 4 }
			expect(shouldPostVerifyServerFilter({ operator: EDataFilterOperator.Equal, field: { name: '\uFB03' }, active: true }, enc4)).toBe(true)
			expect(shouldPostVerifyServerFilter({ operator: EDataFilterOperator.Equal, field: { name: '\uFB03x' }, active: true }, enc4)).toBe(false)

			// CSearchIndex.requiresPostVerification mirrors the same post-normalization check
			const idx = new CSearchIndex(hmacSecret, ['name'], { kdfIterations: 1000, asciiFold: true, minSearchLength: 4 })
			expect(idx.requiresPostVerification({ operator: EDataFilterOperator.Equal, field: { name: '\uFB03' }, active: true })).toBe(true)
			expect(idx.requiresPostVerification({ operator: EDataFilterOperator.Equal, field: { name: '\uFB03x' }, active: true })).toBe(false)
		})
	})
})
