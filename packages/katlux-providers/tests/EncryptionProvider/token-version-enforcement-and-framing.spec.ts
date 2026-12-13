import { describe, it, expect } from 'vitest'
import {
	BLIND_INDEX_FRAMING_VERSION,
	CKeyManager,
	CWebCryptoEncryptionProvider,
	assertSupportedBlindIndexFraming,
	computeBlindIndexSchemeId,
	isFieldBlindIndexStale,
	reencryptBatch,
	reencryptDataset,
	rewriteEncryptedFilters,
	validateReindexTokenVersioning,
	type IBlindIndexKeyring
} from '#providers/EncryptionProvider/index'
import { EDataFilterOperator } from '#providers/types'
import { createAesKey, createHmacKey } from '#providers/EncryptionProvider/reencryptDataset.fixtures'

describe('Legacy Unframed Removal & Re-Indexing Token Version Enforcement', () => {
	describe('1. Framing validation and removal of legacy-unframed format', () => {
		it('accepts default and explicit lp1 framing in computeBlindIndexSchemeId and computeBlindIndex', async () => {
			const hmac = await createHmacKey()
			const defaultScheme = computeBlindIndexSchemeId({})
			const explicitScheme = computeBlindIndexSchemeId({ framing: BLIND_INDEX_FRAMING_VERSION })

			expect(defaultScheme).toBe(explicitScheme)
			expect(defaultScheme.startsWith('lp1|')).toBe(true)
			expect(() => assertSupportedBlindIndexFraming(undefined)).not.toThrow()
			expect(() => assertSupportedBlindIndexFraming('lp1')).not.toThrow()

			const token = await CKeyManager.computeBlindIndex('alice@example.com', hmac, {
				field: 'email',
				type: 'eq'
			})
			expect(token).toMatch(/^[a-f0-9]{64}$/)
		})

		it('rejects legacy-unframed and unknown framing values at runtime with ERR_BIDX_UNSUPPORTED_FRAMING', async () => {
			const hmac = await createHmacKey()

			for (const badFraming of ['legacy-unframed', 'unframed', 'v0', ''] as const) {
				expect(() => assertSupportedBlindIndexFraming(badFraming)).toThrow(/ERR_BIDX_UNSUPPORTED_FRAMING/)
				expect(() => computeBlindIndexSchemeId({ framing: badFraming as any })).toThrow(/ERR_BIDX_UNSUPPORTED_FRAMING/)
				await expect(
					CKeyManager.computeBlindIndex('alice@example.com', hmac, {
						field: 'email',
						type: 'eq',
						framing: badFraming
					} as any)
				).rejects.toThrow(/ERR_BIDX_UNSUPPORTED_FRAMING/)
			}
		})

		it('rejects expectedTokenScheme referencing legacy-unframed in rewriteEncryptedFilters with ERR_BIDX_SCHEME_MISMATCH', async () => {
			const hmac = await createHmacKey()
			const keyring: IBlindIndexKeyring = {
				activeKid: 'k1',
				keys: { k1: { key: hmac, status: 'active' } }
			}

			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Equal, field: { email: 'alice@example.com' }, active: true },
					{
						blindIndexFields: { email: keyring },
						expectedTokenScheme: 'legacy-unframed|scope=field-type|locale=default|asciiFold=0|norm=none'
					}
				)
			).rejects.toThrow(/ERR_BIDX_SCHEME_MISMATCH/)
		})

		it('detects legacy-unframed persisted scheme rows as stale and migrates them to lp1 with explicit tokenVersion without AES churn', async () => {
			const aesV2 = await createAesKey()
			const hmac = await createHmacKey()
			const keyring: IBlindIndexKeyring = {
				activeKid: 'k1',
				keys: { k1: { key: hmac, status: 'active' } }
			}
			const cipherV2 = new CWebCryptoEncryptionProvider(aesV2, { kid: 'v2' })
			const encrypted = await cipherV2.encrypt({ id: 'legacy-1', email: 'alice@example.com', updatedAt: 1 }, { fields: ['email'] })

			const row: Record<string, any> = {
				...encrypted,
				email_bidx: 'a'.repeat(64),
				email_bidx_version: 'v1',
				email_bidx_scheme: 'legacy-unframed|scope=field-type|locale=default|asciiFold=0|norm=none'
			}

			// Even without persistScheme: true, persisted legacy-unframed scheme is detected as stale
			expect(
				isFieldBlindIndexStale(row, 'email', {
					targetKid: 'v2',
					keyring: { v2: aesV2 },
					encryptedFields: ['email'],
					blindIndex: { fields: ['email'], keyring, version: 'v2', versionTag: true }
				})
			).toBe(true)

			// Same version ('v1') must be rejected because scheme changed from legacy-unframed -> lp1
			await expect(
				reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v2: aesV2 },
					encryptedFields: ['email'],
					blindIndex: { fields: ['email'], keyring, version: 'v1' }
				})
			).rejects.toThrow(/ERR_REINDEX_VERSION_BUMP_REQUIRED/)

			// Advancing to version 'v2' re-indexes cleanly to lp1 without churning AES envelope
			const migrated = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: { v2: aesV2 },
				encryptedFields: ['email'],
				blindIndex: { fields: ['email'], keyring, version: 'v2', versionTag: true }
			})
			expect(migrated.migratedCount).toBe(1)
			const patch = migrated.rows[0].patch as Record<string, any>
			expect(patch.email).toBeUndefined()
			expect(patch.email_bidx).toMatch(/^v2:[a-f0-9]{64}$/)
			expect(patch.email_bidx_version).toBe('v2')
			expect(patch.email_bidx_scheme).toBe(computeBlindIndexSchemeId({}))
		})
	})

	describe('2. Explicit token version enforcement during re-indexing', () => {
		it('requires explicit valid tokenVersion in reencryptBatch and reencryptDataset when blindIndex or trigramFields are configured', async () => {
			const aesV1 = await createAesKey()
			const aesV2 = await createAesKey()
			const hmac = await createHmacKey()
			const keyring: IBlindIndexKeyring = {
				activeKid: 'k1',
				keys: { k1: { key: hmac, status: 'active' } }
			}
			const cipherV1 = new CWebCryptoEncryptionProvider(aesV1, { kid: 'v1' })
			const row = await cipherV1.encrypt({ id: 1, email: 'alice@example.com', name: 'Alice', updatedAt: 1 }, { fields: ['email', 'name'] })

			// Missing tokenVersion on blindIndex
			await expect(
				reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: aesV1, v2: aesV2 },
					encryptedFields: ['email'],
					blindIndex: { fields: ['email'], keyring }
				})
			).rejects.toThrow(/ERR_REINDEX_TOKEN_VERSION_REQUIRED/)

			// Missing tokenVersion on trigramFields with blindIndexKeyring
			await expect(
				reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: aesV1, v2: aesV2 },
					encryptedFields: ['name'],
					trigramFields: ['name'],
					blindIndexKeyring: keyring
				})
			).rejects.toThrow(/ERR_REINDEX_TOKEN_VERSION_REQUIRED/)

			// Fail-fast in reencryptDataset before fetching any rows
			let fetchCalled = false
			await expect(
				reencryptDataset({
					targetKid: 'v2',
					keyring: { v1: aesV1, v2: aesV2 },
					encryptedFields: ['email'],
					blindIndex: { fields: ['email'], keyring },
					fetchBatch: async () => {
						fetchCalled = true
						return { rows: [] }
					},
					updateRow: async () => true
				})
			).rejects.toThrow(/ERR_REINDEX_TOKEN_VERSION_REQUIRED/)
			expect(fetchCalled).toBe(false)

			// Invalid tokenVersion values: empty, whitespace, 'unversioned', contains ':', NaN, Infinity
			for (const badVersion of ['', '   ', 'unversioned', 'UNVERSIONED', 'v1:bad', Number.NaN, Number.POSITIVE_INFINITY] as any[]) {
				expect(() =>
					validateReindexTokenVersioning({
						targetKid: 'v2',
						keyring: { v1: aesV1, v2: aesV2 },
						encryptedFields: ['email'],
						tokenVersion: badVersion,
						blindIndex: { fields: ['email'], keyring }
					})
				).toThrow(/ERR_REINDEX_TOKEN_VERSION_REQUIRED/)
			}
		})

		it('does NOT require tokenVersion for pure AES envelope re-encryption without blind-index or trigram re-indexing', async () => {
			const aesV1 = await createAesKey()
			const aesV2 = await createAesKey()
			const cipherV1 = new CWebCryptoEncryptionProvider(aesV1, { kid: 'v1' })
			const row = await cipherV1.encrypt({ id: 1, secret: 'top-secret', updatedAt: 1 }, { fields: ['secret'] })

			const result = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: { v1: aesV1, v2: aesV2 },
				encryptedFields: ['secret']
			})
			expect(result.migratedCount).toBe(1)
			expect((result.rows[0].patch.secret as any).kid).toBe('v2')
		})

		it('rejects conflicting version declarations, invalid versionTag strings, and target version listed in staleTokenVersions', async () => {
			const aesV1 = await createAesKey()
			const aesV2 = await createAesKey()
			const hmac = await createHmacKey()
			const keyring: IBlindIndexKeyring = {
				activeKid: 'k1',
				keys: { k1: { key: hmac, status: 'active' } }
			}

			// Conflicting top-level tokenVersion vs blindIndex.version
			expect(() =>
				validateReindexTokenVersioning({
					targetKid: 'v2',
					keyring: { v1: aesV1, v2: aesV2 },
					encryptedFields: ['email'],
					tokenVersion: 'v2',
					blindIndex: { fields: ['email'], keyring, version: 'v3' }
				})
			).toThrow(/ERR_REINDEX_VERSION_CONFLICT/)

			// Target version present in staleTokenVersions
			expect(() =>
				validateReindexTokenVersioning({
					targetKid: 'v2',
					keyring: { v1: aesV1, v2: aesV2 },
					encryptedFields: ['email'],
					staleTokenVersions: ['v1', 'v2'],
					blindIndex: { fields: ['email'], keyring, version: 'v2' }
				})
			).toThrow(/ERR_REINDEX_VERSION_CONFLICT/)

			// Invalid versionTag string values
			for (const badTag of ['', '  ', 'unversioned', 'v2:tag']) {
				expect(() =>
					validateReindexTokenVersioning({
						targetKid: 'v2',
						keyring: { v1: aesV1, v2: aesV2 },
						encryptedFields: ['email'],
						blindIndex: { fields: ['email'], keyring, version: 'v2', versionTag: badTag }
					})
				).toThrow(/ERR_REINDEX_VERSION_CONFLICT/)
			}

			// Matching top-level tokenVersion and blindIndex.version succeeds
			expect(() =>
				validateReindexTokenVersioning({
					targetKid: 'v2',
					keyring: { v1: aesV1, v2: aesV2 },
					encryptedFields: ['email'],
					tokenVersion: 2,
					staleTokenVersions: [1, 'unversioned'],
					blindIndex: { fields: ['email'], keyring, version: 2, versionTag: 'v2' }
				})
			).not.toThrow()
		})

		it('enforces version bump when normalization or scope scheme changes on equality and trigram indexes, and supports rolling version transitions', async () => {
			const aesV1 = await createAesKey()
			const aesV2 = await createAesKey()
			const hmac = await createHmacKey()
			const keyring: IBlindIndexKeyring = {
				activeKid: 'k1',
				keys: { k1: { key: hmac, status: 'active' } }
			}
			const cipherV1 = new CWebCryptoEncryptionProvider(aesV1, { kid: 'v1' })
			const cipherV2 = new CWebCryptoEncryptionProvider(aesV2, { kid: 'v2' })

			const row1Enc = await cipherV1.encrypt({ id: 'r1', city: 'IŞIK', updatedAt: 1 }, { fields: ['city'] })
			const row2Enc = await cipherV2.encrypt({ id: 'r2', city: 'İZMİR', updatedAt: 1 }, { fields: ['city'] })

			const enScheme = computeBlindIndexSchemeId({ locale: 'en' })
			const trScheme = computeBlindIndexSchemeId({ locale: 'tr' })

			const row1: Record<string, any> = {
				...row1Enc,
				city_bidx: await CKeyManager.computeWriteBlindIndex('IŞIK', keyring, {
					field: 'city',
					type: 'eq',
					locale: 'en',
					version: 'v1',
					versionTag: true
				}),
				city_bidx_version: 'v1',
				city_bidx_scheme: enScheme,
				city_trigrams: [
					await CKeyManager.computeWriteBlindIndex('işı', keyring, {
						field: 'city',
						type: 'tri',
						locale: 'en',
						version: 'v1',
						versionTag: true
					})
				],
				city_trigrams_version: 'v1',
				city_trigrams_scheme: enScheme
			}

			// 1. Negative: changing locale from 'en' -> 'tr' while keeping version 'v1' throws ERR_REINDEX_VERSION_BUMP_REQUIRED
			// and does NOT emit a partial AES patch when onRowError: 'record' is used
			await expect(
				reencryptBatch([row1], {
					targetKid: 'v2',
					keyring: { v1: aesV1, v2: aesV2 },
					encryptedFields: ['city'],
					locale: 'tr',
					blindIndex: { fields: ['city'], keyring, version: 'v1', versionTag: true, persistScheme: true }
				})
			).rejects.toThrow(/ERR_REINDEX_VERSION_BUMP_REQUIRED/)

			const recordedFailure = await (globalThis as any).allowExpectedWarnings(() =>
				reencryptBatch([row1], {
					targetKid: 'v2',
					keyring: { v1: aesV1, v2: aesV2 },
					encryptedFields: ['city'],
					trigramFields: ['city'],
					locale: 'tr',
					onRowError: 'record',
					blindIndex: { keyring, version: 'v1', versionTag: true, persistScheme: true }
				})
			)
			expect(recordedFailure.failedRows).toHaveLength(1)
			expect(String(recordedFailure.failedRows[0].error)).toMatch(/ERR_REINDEX_VERSION_BUMP_REQUIRED/)
			expect(recordedFailure.rows[0].needsUpdate).toBe(false)
			expect(recordedFailure.rows[0].patch).toEqual({})

			// 2. Positive: bumping version 'v1' -> 'v2' migrates cleanly and preserves rolling query compatibility
			const row2Unmigrated: Record<string, any> = {
				...row2Enc,
				city_bidx: await CKeyManager.computeWriteBlindIndex('İZMİR', keyring, {
					field: 'city',
					type: 'eq',
					locale: 'en',
					version: 'v1',
					versionTag: true
				}),
				city_bidx_version: 'v1',
				city_bidx_scheme: enScheme
			}

			const bumped = await reencryptBatch([row1], {
				targetKid: 'v2',
				keyring: { v1: aesV1, v2: aesV2 },
				encryptedFields: ['city'],
				trigramFields: ['city'],
				locale: 'tr',
				blindIndex: { fields: ['city'], keyring, version: 'v2', versionTag: true, persistScheme: true }
			})
			expect(bumped.migratedCount).toBe(1)
			const migratedRow1 = bumped.rows[0].row as Record<string, any>
			expect(migratedRow1.city_bidx_version).toBe('v2')
			expect(migratedRow1.city_bidx_scheme).toBe(trScheme)
			expect(migratedRow1.city_trigrams_version).toBe('v2')
			expect(migratedRow1.city_trigrams_scheme).toBe(trScheme)

			// Rolling query finds migrated v2 (tr) AND not-yet-migrated v1 (en) rows simultaneously
			const queryV2 = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Equal, field: { city: 'IŞIK' }, active: true },
				{
					locale: 'tr',
					version: 'v2',
					versionTag: true,
					previousVersions: [{ version: 'v1', versionTag: true, locale: 'en' }],
					blindIndexFields: { city: keyring }
				}
			)
			expect((queryV2.filters as any).field.city_bidx).toContain(migratedRow1.city_bidx)

			const queryV1 = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Equal, field: { city: 'İZMİR' }, active: true },
				{
					locale: 'tr',
					version: 'v2',
					versionTag: true,
					previousVersions: [{ version: 'v1', versionTag: true, locale: 'en' }],
					blindIndexFields: { city: keyring }
				}
			)
			expect((queryV1.filters as any).field.city_bidx).toContain(row2Unmigrated.city_bidx)

			// 3. Positive: explicit allowSameVersionReindex: true permits intentional in-place repair
			const repaired = await reencryptBatch([row2Unmigrated], {
				targetKid: 'v2',
				keyring: { v2: aesV2 },
				encryptedFields: ['city'],
				locale: 'tr',
				allowSameVersionReindex: true,
				blindIndex: { fields: ['city'], keyring, version: 'v1', versionTag: true, persistScheme: true }
			})
			expect(repaired.migratedCount).toBe(1)
			expect((repaired.rows[0].patch as any).city).toBeUndefined()
			expect((repaired.rows[0].patch as any).city_bidx_version).toBe('v1')
			expect((repaired.rows[0].patch as any).city_bidx_scheme).toBe(trScheme)
		})
	})
})

