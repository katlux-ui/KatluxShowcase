import { describe, it, expect } from 'vitest'
import {
	BLIND_INDEX_FRAMING_VERSION,
	CKeyManager,
	CSearchIndex,
	CWebCryptoEncryptionProvider,
	assertValidBlindIndexSchemeId,
	computeBlindIndexSchemeId,
	extractBlindIndexTokenTag,
	isFieldBlindIndexStale,
	parseBlindIndexSchemeId,
	reencryptBatch,
	reencryptDataset,
	rewriteEncryptedFilters,
	verifyRowBlindIndexScheme,
	type IBlindIndexKeyring
} from '#providers/EncryptionProvider/index'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { buildEncryptedFilterRewriteOptions } from '#providers/DataProvider/outboundFilter'
import { EDataFilterOperator } from '#providers/types'
import { createAesKey, createHmacKey } from '#providers/EncryptionProvider/reencryptDataset.fixtures'

async function expectCodedError(
	fn: () => unknown | Promise<unknown>,
	expectedCode: string,
	expectedPattern?: RegExp
): Promise<Error & { code?: string }> {
	let caught: unknown
	try {
		await fn()
	} catch (err) {
		caught = err
	}
	expect(caught).toBeInstanceOf(Error)
	const coded = caught as Error & { code?: string }
	expect(coded.code).toBe(expectedCode)
	expect(coded.message).toContain(expectedCode)
	expect(coded.message).toMatch(/reencryptDataset/)
	if (expectedPattern) {
		expect(coded.message).toMatch(expectedPattern)
	}
	return coded
}

describe('Blind-Index Scheme & Token Tag Verification at Query Time', () => {
	describe('1. Scheme parser and validator primitives', () => {
		it('parses valid canonical lp1 scheme identifiers and rejects malformed values', () => {
			const canonical = computeBlindIndexSchemeId({
				locale: 'tr-TR',
				asciiFold: true,
				normalizerId: 'tr/custom-v1',
				includeKidInHmac: true
			})
			const parsed = parseBlindIndexSchemeId(canonical)
			expect(parsed).toEqual({
				framing: BLIND_INDEX_FRAMING_VERSION,
				scope: 'field-type+kid',
				includeKidInHmac: true,
				legacyUnscopedTokens: false,
				locale: 'tr-TR',
				asciiFold: true,
				norm: 'tr/custom-v1'
			})

			expect(parseBlindIndexSchemeId(undefined)).toBeNull()
			expect(parseBlindIndexSchemeId(null)).toBeNull()
			expect(parseBlindIndexSchemeId('')).toBeNull()
			expect(parseBlindIndexSchemeId('not-a-scheme')).toBeNull()
			expect(parseBlindIndexSchemeId('lp1|scope=invalid|locale=default|asciiFold=0|norm=none')).toBeNull()
			expect(parseBlindIndexSchemeId('lp1|scope=field-type|locale=default|asciiFold=2|norm=none')).toBeNull()
			expect(parseBlindIndexSchemeId('lp1|scope=field-type|locale=%E0%A4%A|asciiFold=0|norm=none')).toBeNull()

			expect(extractBlindIndexTokenTag('a'.repeat(64))).toBeNull()
			expect(extractBlindIndexTokenTag(`v2:${'a'.repeat(64)}`)).toBe('v2')
			expect(extractBlindIndexTokenTag('not-a-token')).toBeNull()
		})

		it('throws ERR_BIDX_SCHEME_MISSING on missing/empty scheme tags pointing to reencryptDataset', async () => {
			const expected = computeBlindIndexSchemeId({})
			for (const missing of [undefined, null, '', '   ']) {
				await expectCodedError(
					() => assertValidBlindIndexSchemeId(missing, expected, { field: 'email', column: 'email_bidx_scheme' }),
					'ERR_BIDX_SCHEME_MISSING',
					/email_bidx_scheme/
				)
				await expectCodedError(
					() => CKeyManager.assertValidBlindIndexSchemeId(missing, expected),
					'ERR_BIDX_SCHEME_MISSING'
				)
			}
		})

		it('throws ERR_BIDX_SCHEME_UNKNOWN on legacy-unframed, unknown framing, or malformed scheme tags', async () => {
			const expected = computeBlindIndexSchemeId({})
			const unknownSchemes = [
				'legacy-unframed|scope=field-type|locale=default|asciiFold=0|norm=none',
				'lp2|scope=field-type|locale=default|asciiFold=0|norm=none',
				'v0|scope=field-type|locale=default|asciiFold=0|norm=none',
				'garbage-scheme',
				12345
			]
			for (const badScheme of unknownSchemes) {
				await expectCodedError(
					() => assertValidBlindIndexSchemeId(badScheme, expected, { field: 'email' }),
					'ERR_BIDX_SCHEME_UNKNOWN'
				)
			}
		})

		it('throws ERR_BIDX_SCHEME_MISMATCH on valid lp1 scheme that diverges from active query options', async () => {
			const trScheme = computeBlindIndexSchemeId({ locale: 'tr' })
			const enScheme = computeBlindIndexSchemeId({ locale: 'en' })
			const unscopedScheme = computeBlindIndexSchemeId({ legacyUnscopedTokens: true })

			await expectCodedError(
				() => assertValidBlindIndexSchemeId(enScheme, trScheme, { field: 'city' }),
				'ERR_BIDX_SCHEME_MISMATCH'
			)
			await expectCodedError(
				() => assertValidBlindIndexSchemeId(unscopedScheme, trScheme, { field: 'city' }),
				'ERR_BIDX_SCHEME_MISMATCH'
			)

			// Positive: matching scheme or explicitly allowed rolling migration scheme succeeds
			expect(assertValidBlindIndexSchemeId(trScheme, trScheme).locale).toBe('tr')
			expect(
				assertValidBlindIndexSchemeId(enScheme, trScheme, { allowedSchemes: [enScheme] }).locale
			).toBe('en')
		})
	})

	describe('2. CSearchIndex & CFlatClientDataProvider fail loudly on untagged or mismatched stored rows', () => {
		it('fails loudly with ERR_BIDX_SCHEME_MISSING on legacy untagged equality and trigram rows instead of returning empty results', async () => {
			const hmacKey = await createHmacKey()
			const index = new CSearchIndex(hmacKey, ['email', 'name'])

			// Legacy unframed / untagged row: has raw 64-char hex tokens without *_scheme metadata
			const legacyRow = {
				id: 'legacy-untagged-1',
				email: { __encrypted: true, ciphertext: 'cipher-1', iv: 'iv-1' },
				name: { __encrypted: true, ciphertext: 'cipher-2', iv: 'iv-2' },
				email_bidx: 'a'.repeat(64),
				name_trigrams: ['b'.repeat(64), 'c'.repeat(64)]
			}

			await index.indexRows([legacyRow])

			// Direct evaluateField throws ERR_BIDX_SCHEME_MISSING (not false)
			await expectCodedError(
				() => index.evaluateField(EDataFilterOperator.Equal, legacyRow, 'email', 'alice@example.com'),
				'ERR_BIDX_SCHEME_MISSING'
			)
			await expectCodedError(
				() => index.evaluateField(EDataFilterOperator.In, legacyRow, 'email', ['alice@example.com']),
				'ERR_BIDX_SCHEME_MISSING'
			)
			await expectCodedError(
				() => index.evaluateField(EDataFilterOperator.Contains, legacyRow, 'name', 'alice'),
				'ERR_BIDX_SCHEME_MISSING'
			)
			await expectCodedError(
				() => index.evaluateField(EDataFilterOperator.In, legacyRow, 'name', 'alice'),
				'ERR_BIDX_SCHEME_MISSING'
			)

			// Compiled createFilterEvaluator throws ERR_BIDX_SCHEME_MISSING when evaluating the row
			const eqEval = await index.createFilterEvaluator({
				operator: EDataFilterOperator.Equal,
				field: { email: 'alice@example.com' },
				active: true
			})
			await expectCodedError(() => eqEval!(legacyRow), 'ERR_BIDX_SCHEME_MISSING')

			const inEval = await index.createFilterEvaluator({
				operator: EDataFilterOperator.In,
				field: { email: ['alice@example.com'] },
				active: true
			})
			await expectCodedError(() => inEval!(legacyRow), 'ERR_BIDX_SCHEME_MISSING')

			const triEval = await index.createFilterEvaluator({
				operator: EDataFilterOperator.Contains,
				field: { name: 'alice' },
				active: true
			})
			await expectCodedError(() => triEval!(legacyRow), 'ERR_BIDX_SCHEME_MISSING')
		})

		it('fails loudly with ERR_BIDX_SCHEME_UNKNOWN and ERR_BIDX_SCHEME_MISMATCH on unknown/drifted row schemes and version tags', async () => {
			const hmacKey = await createHmacKey()
			const index = new CSearchIndex(hmacKey, ['email', 'name'], { locale: 'tr' })

			const rowLegacyFramed = {
				id: 'row-legacy-framed',
				email: { __encrypted: true, ciphertext: 'c1', iv: 'i1' },
				email_bidx: 'a'.repeat(64),
				email_bidx_scheme: 'legacy-unframed|scope=field-type|locale=tr|asciiFold=0|norm=none'
			}
			const rowUnknownFraming = {
				id: 'row-unknown-framing',
				email: { __encrypted: true, ciphertext: 'c2', iv: 'i2' },
				email_bidx: 'b'.repeat(64),
				email_bidx_scheme: 'lp2|scope=field-type|locale=tr|asciiFold=0|norm=none'
			}
			const rowDriftedLocale = {
				id: 'row-drifted-locale',
				email: { __encrypted: true, ciphertext: 'c3', iv: 'i3' },
				email_bidx: 'c'.repeat(64),
				email_bidx_scheme: computeBlindIndexSchemeId({ locale: 'en' })
			}
			const rowUnexpectedTag = {
				id: 'row-unexpected-tag',
				email: { __encrypted: true, ciphertext: 'c4', iv: 'i4' },
				email_bidx: `v9:${'d'.repeat(64)}`,
				email_bidx_scheme: computeBlindIndexSchemeId({ locale: 'tr' })
			}

			await index.indexRows([rowLegacyFramed, rowUnknownFraming, rowDriftedLocale, rowUnexpectedTag])

			await expectCodedError(
				() => index.evaluateField(EDataFilterOperator.Equal, rowLegacyFramed, 'email', 'ışık@example.com'),
				'ERR_BIDX_SCHEME_UNKNOWN'
			)
			await expectCodedError(
				() => index.evaluateField(EDataFilterOperator.Equal, rowUnknownFraming, 'email', 'ışık@example.com'),
				'ERR_BIDX_SCHEME_UNKNOWN'
			)
			await expectCodedError(
				() => index.evaluateField(EDataFilterOperator.Equal, rowDriftedLocale, 'email', 'ışık@example.com'),
				'ERR_BIDX_SCHEME_MISMATCH'
			)
			await expectCodedError(
				() => index.evaluateField(EDataFilterOperator.Equal, rowUnexpectedTag, 'email', 'ışık@example.com'),
				'ERR_BIDX_SCHEME_MISMATCH'
			)

			// Version-tagged index rejects untagged tokens (ERR_BIDX_SCHEME_MISSING) and mismatched tag (ERR_BIDX_SCHEME_MISMATCH)
			const versionedIndex = new CSearchIndex(hmacKey, ['email'], { version: 'v2', versionTag: true })
			const untaggedWithLp1Scheme = {
				id: 'row-no-tag',
				email: { __encrypted: true, ciphertext: 'c5', iv: 'i5' },
				email_bidx: 'e'.repeat(64),
				email_bidx_scheme: computeBlindIndexSchemeId({})
			}
			const wrongTagRow = {
				id: 'row-v1-tag',
				email: { __encrypted: true, ciphertext: 'c6', iv: 'i6' },
				email_bidx: `v1:${'f'.repeat(64)}`,
				email_bidx_scheme: computeBlindIndexSchemeId({})
			}
			const validV2Token = await CKeyManager.computeBlindIndex('alice@example.com', hmacKey, {
				field: 'email',
				type: 'eq',
				version: 'v2',
				versionTag: true
			})
			const validV2Row = {
				id: 'row-v2-ok',
				email: { __encrypted: true, ciphertext: 'c7', iv: 'i7' },
				email_bidx: validV2Token,
				email_bidx_scheme: computeBlindIndexSchemeId({})
			}

			await versionedIndex.indexRows([untaggedWithLp1Scheme, wrongTagRow, validV2Row])

			await expectCodedError(
				() => versionedIndex.evaluateField(EDataFilterOperator.Equal, untaggedWithLp1Scheme, 'email', 'alice@example.com'),
				'ERR_BIDX_SCHEME_MISSING'
			)
			await expectCodedError(
				() => versionedIndex.evaluateField(EDataFilterOperator.Equal, wrongTagRow, 'email', 'alice@example.com'),
				'ERR_BIDX_SCHEME_MISMATCH'
			)
			expect(
				await versionedIndex.evaluateField(EDataFilterOperator.Equal, validV2Row, 'email', 'alice@example.com')
			).toBe(true)

			// Even with allowUntaggedLegacyTokens: true, unknown/legacy schemes STILL fail closed
			const optOutIndex = new CSearchIndex(hmacKey, ['email'], {
				locale: 'tr',
				allowUntaggedLegacyTokens: true
			})
			await optOutIndex.indexRow(rowLegacyFramed)
			await expectCodedError(
				() => optOutIndex.evaluateField(EDataFilterOperator.Equal, rowLegacyFramed, 'email', 'ışık@example.com'),
				'ERR_BIDX_SCHEME_UNKNOWN'
			)
		})

		it('surfaces ERR_BIDX_SCHEME_MISSING in CFlatClientDataProvider.error instead of silent empty results, and succeeds after reencryptDataset', async () => {
			const aesKey = await createAesKey()
			const hmacKey = await createHmacKey()
			const keyring: IBlindIndexKeyring = {
				activeKid: 'k1',
				keys: { k1: { key: hmacKey, status: 'active' } }
			}
			const cipher = new CWebCryptoEncryptionProvider(aesKey, { kid: 'v2' })
			const encrypted = await cipher.encrypt(
				{ id: 1, email: 'alice@example.com', updatedAt: 1 },
				{ fields: ['email'] }
			)

			// Legacy untagged row: has legacy unframed hex token without email_bidx_scheme
			const legacyRow: Record<string, unknown> = {
				...encrypted,
				email_bidx: '0'.repeat(64)
			}

			const provider = new CFlatClientDataProvider({
				encryption: {
					enabled: true,
					key: aesKey,
					hmacKey,
					preEncrypted: true,
					searchIndex: true,
					fields: ['email'],
					blindIndexFields: ['email']
				}
			})

			await provider.searchIndex!.indexRow(legacyRow)
			provider.allData = [legacyRow]
			provider.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { email: 'alice@example.com' },
				active: true
			})

			await (globalThis as any).allowExpectedWarnings(async () => {
				await provider.loadPageData()
			})

			// Provider must report explicit coded error (not silent empty results with error === null)
			expect(provider.error).toBeInstanceOf(Error)
			expect((provider.error as Error & { code?: string }).code).toBe('ERR_BIDX_SCHEME_MISSING')
			expect((provider.error as Error).message).toMatch(/reencryptDataset/)

			// Follow the re-index path pointed to by the error: reencryptDataset persists *_bidx_scheme by default!
			expect(
				isFieldBlindIndexStale(legacyRow, 'email', {
					targetKid: 'v2',
					keyring: { v2: aesKey },
					encryptedFields: ['email'],
					blindIndex: { fields: ['email'], keyring, version: 'v2' }
				})
			).toBe(true)

			let migratedRow: Record<string, unknown> = legacyRow
			const summary = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v2: aesKey },
				encryptedFields: ['email'],
				blindIndex: { fields: ['email'], keyring, version: 'v2' },
				fetchBatch: async () => ({ rows: [legacyRow], totalCount: 1 }),
				updateRow: async (_id, patch) => {
					migratedRow = { ...legacyRow, ...patch }
					return true
				}
			})

			expect(summary.migratedRows).toBe(1)
			expect(migratedRow.email_bidx_scheme).toBe(computeBlindIndexSchemeId({}))

			// Re-querying the migrated row succeeds cleanly with zero error
			const freshProvider = new CFlatClientDataProvider({
				encryption: {
					enabled: true,
					key: aesKey,
					hmacKey,
					preEncrypted: true,
					searchIndex: true,
					fields: ['email'],
					blindIndexFields: ['email']
				}
			})
			await freshProvider.searchIndex!.indexRow(migratedRow)
			freshProvider.allData = [migratedRow]
			freshProvider.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { email: 'alice@example.com' },
				active: true
			})
			await freshProvider.loadPageData()
			expect(freshProvider.error).toBeNull()
			expect(freshProvider.filteredData).toHaveLength(1)
			expect(freshProvider.pageData[0].email).toBe('alice@example.com')
		})
	})

	describe('3. rewriteEncryptedFilters, verifyRowBlindIndexScheme, and outboundFilter scheme enforcement', () => {
		it('fails loudly in rewriteEncryptedFilters on missing/empty, unknown, or mismatched scheme tags (top-level and per-field)', async () => {
			const hmacKey = await createHmacKey()
			const keyring: IBlindIndexKeyring = {
				activeKid: 'k1',
				keys: { k1: { key: hmacKey, status: 'active' } }
			}
			const filter = {
				operator: EDataFilterOperator.Equal,
				field: { email: 'alice@example.com' },
				active: true
			}

			// Missing / empty expectedTokenScheme or persistedTokenScheme -> ERR_BIDX_SCHEME_MISSING
			for (const emptyScheme of ['', '   ', null, undefined]) {
				await expectCodedError(
					() => rewriteEncryptedFilters(filter, {
						blindIndexFields: { email: keyring },
						expectedTokenScheme: emptyScheme as any
					}),
					'ERR_BIDX_SCHEME_MISSING'
				)
				await expectCodedError(
					() => rewriteEncryptedFilters(filter, {
						blindIndexFields: { email: keyring },
						persistedTokenScheme: emptyScheme as any
					}),
					'ERR_BIDX_SCHEME_MISSING'
				)
			}

			// requireTokenScheme: true without any scheme -> ERR_BIDX_SCHEME_MISSING
			await expectCodedError(
				() => rewriteEncryptedFilters(filter, {
					blindIndexFields: { email: keyring },
					requireTokenScheme: true
				}),
				'ERR_BIDX_SCHEME_MISSING'
			)

			// Unknown / legacy-unframed persistedTokenScheme -> ERR_BIDX_SCHEME_UNKNOWN
			await expectCodedError(
				() => rewriteEncryptedFilters(filter, {
					blindIndexFields: { email: keyring },
					persistedTokenScheme: 'legacy-unframed|scope=field-type|locale=default|asciiFold=0|norm=none'
				}),
				'ERR_BIDX_SCHEME_UNKNOWN'
			)
			await expectCodedError(
				() => rewriteEncryptedFilters(filter, {
					blindIndexFields: { email: keyring },
					persistedTokenScheme: 'lp2|scope=field-type|locale=default|asciiFold=0|norm=none'
				}),
				'ERR_BIDX_SCHEME_UNKNOWN'
			)

			// Mismatched valid lp1 persistedTokenScheme -> ERR_BIDX_SCHEME_MISMATCH
			await expectCodedError(
				() => rewriteEncryptedFilters(filter, {
					locale: 'tr',
					blindIndexFields: { email: keyring },
					persistedTokenScheme: computeBlindIndexSchemeId({ locale: 'en' })
				}),
				'ERR_BIDX_SCHEME_MISMATCH'
			)

			// Per-field persistedTokenScheme & expectedTokenScheme validation
			await expectCodedError(
				() => rewriteEncryptedFilters(filter, {
					blindIndexFields: {
						email: { keyring, locale: 'tr', persistedTokenScheme: null }
					}
				}),
				'ERR_BIDX_SCHEME_MISSING'
			)
			await expectCodedError(
				() => rewriteEncryptedFilters(filter, {
					blindIndexFields: {
						email: { keyring, locale: 'tr', persistedTokenScheme: 'lp2|scope=field-type|locale=tr|asciiFold=0|norm=none' }
					}
				}),
				'ERR_BIDX_SCHEME_UNKNOWN'
			)
			await expectCodedError(
				() => rewriteEncryptedFilters(filter, {
					blindIndexFields: {
						email: { keyring, locale: 'tr', expectedTokenScheme: computeBlindIndexSchemeId({ locale: 'en' }) }
					}
				}),
				'ERR_BIDX_SCHEME_MISMATCH'
			)

			// Unsupported framing on options or previousVersions -> ERR_BIDX_UNSUPPORTED_FRAMING
			await expectCodedError(
				() => rewriteEncryptedFilters(filter, {
					blindIndexFields: { email: keyring },
					framing: 'legacy-unframed' as any
				}),
				'ERR_BIDX_UNSUPPORTED_FRAMING'
			)
			await expectCodedError(
				() => rewriteEncryptedFilters(filter, {
					blindIndexFields: { email: keyring },
					previousVersions: [{ version: 'v1', framing: 'lp2' as any }]
				}),
				'ERR_BIDX_UNSUPPORTED_FRAMING'
			)

			// Positive: matching persistedTokenScheme & rolling previousVersions succeed
			const okResult = await rewriteEncryptedFilters(filter, {
				locale: 'tr',
				blindIndexFields: {
					email: {
						keyring,
						persistedTokenScheme: computeBlindIndexSchemeId({ locale: 'en' }),
						previousVersions: [{ version: 'v1', locale: 'en' }]
					}
				},
				requireTokenScheme: true
			})
			expect(okResult.totalCandidateTokens).toBeGreaterThan(0)
		})

		it('validates persisted rows via verifyRowBlindIndexScheme and forwards scheme options in buildEncryptedFilterRewriteOptions', async () => {
			const trScheme = computeBlindIndexSchemeId({ locale: 'tr' })
			const enScheme = computeBlindIndexSchemeId({ locale: 'en' })

			// Missing scheme tag -> ERR_BIDX_SCHEME_MISSING
			await expectCodedError(
				() => verifyRowBlindIndexScheme({ email_bidx: 'a'.repeat(64) }, 'email'),
				'ERR_BIDX_SCHEME_MISSING'
			)

			// Unknown scheme tag -> ERR_BIDX_SCHEME_UNKNOWN
			await expectCodedError(
				() => CKeyManager.verifyRowBlindIndexScheme(
					{
						email_bidx: 'a'.repeat(64),
						email_bidx_scheme: 'legacy-unframed|scope=field-type|locale=default|asciiFold=0|norm=none'
					},
					'email'
				),
				'ERR_BIDX_SCHEME_UNKNOWN'
			)

			// Mismatched scheme tag -> ERR_BIDX_SCHEME_MISMATCH
			await expectCodedError(
				() => verifyRowBlindIndexScheme(
					{
						email_bidx: 'a'.repeat(64),
						email_bidx_scheme: enScheme
					},
					'email',
					{ locale: 'tr' }
				),
				'ERR_BIDX_SCHEME_MISMATCH'
			)

			// Positive: matching scheme + rolling allowedVersionTags succeeds
			expect(() =>
				verifyRowBlindIndexScheme(
					{
						email_bidx: `v1:${'a'.repeat(64)}`,
						email_bidx_scheme: trScheme,
						email_trigrams: [`v2:${'b'.repeat(64)}`],
						email_trigrams_scheme: trScheme
					},
					'email',
					{
						locale: 'tr',
						version: 'v2',
						versionTag: true,
						allowedVersionTags: ['v1']
					}
				)
			).not.toThrow()

			// buildEncryptedFilterRewriteOptions forwards persistedTokenScheme and requireTokenScheme
			const rewriteOpts = await buildEncryptedFilterRewriteOptions({
				enabled: true,
				key: 'data-key-material-123456',
				hmacKey: 'hmac-key-material-123456',
				fields: ['email'],
				blindIndexFields: ['email'],
				persistedTokenScheme: trScheme,
				requireTokenScheme: true,
				locale: 'tr',
				kdfIterations: 10_000
			})
			expect(rewriteOpts?.persistedTokenScheme).toBe(trScheme)
			expect(rewriteOpts?.requireTokenScheme).toBe(true)
		})

		it('persists *_bidx_scheme and *_trigrams_scheme by default in reencryptBatch unless persistScheme: false is explicitly set', async () => {
			const aesV1 = await createAesKey()
			const aesV2 = await createAesKey()
			const hmac = await createHmacKey()
			const keyring: IBlindIndexKeyring = {
				activeKid: 'k1',
				keys: { k1: { key: hmac, status: 'active' } }
			}
			const cipherV1 = new CWebCryptoEncryptionProvider(aesV1, { kid: 'v1' })
			const row = await cipherV1.encrypt(
				{ id: 1, email: 'alice@example.com', updatedAt: 1 },
				{ fields: ['email'] }
			)

			// Default persistScheme is now true
			const defaultRes = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: { v1: aesV1, v2: aesV2 },
				encryptedFields: ['email'],
				trigramFields: ['email'],
				blindIndex: { fields: ['email'], keyring, version: 'v2' }
			})
			const defaultPatch = defaultRes.rows[0].patch as Record<string, unknown>
			expect(defaultPatch.email_bidx_scheme).toBe(computeBlindIndexSchemeId({}))
			expect(defaultPatch.email_trigrams_scheme).toBe(computeBlindIndexSchemeId({}))

			// Explicit persistScheme: false opts out of writing new *_scheme columns
			const optOutRes = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: { v1: aesV1, v2: aesV2 },
				encryptedFields: ['email'],
				blindIndex: { fields: ['email'], keyring, version: 'v2', persistScheme: false }
			})
			const optOutPatch = optOutRes.rows[0].patch as Record<string, unknown>
			expect(optOutPatch.email_bidx_scheme).toBeUndefined()
		})
	})
})
