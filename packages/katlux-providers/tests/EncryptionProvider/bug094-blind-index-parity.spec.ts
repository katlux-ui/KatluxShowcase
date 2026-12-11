import { describe, it, expect } from 'vitest'
import {
	CKeyManager,
	CSearchIndex,
	CWebCryptoEncryptionProvider,
	computeBlindIndexSchemeId,
	reencryptBatch,
	reencryptDataset,
	rewriteEncryptedFilters,
	type IBlindIndexKeyring
} from '#providers/EncryptionProvider/index'
import { buildEncryptedFilterRewriteOptions } from '#providers/DataProvider/outboundFilter'
import { EDataFilterOperator } from '#providers/types'
import { createAesKey, createHmacKey } from '#providers/EncryptionProvider/reencryptDataset.fixtures'

/** Minimal in-memory evaluator for rewritten persistence filters (`In`, `Contains`, `Or`, `And`). */
function evaluatePersistenceFilter(node: any, row: Record<string, any>): boolean {
	if (!node) return true
	if (node.operator === EDataFilterOperator.Or && Array.isArray(node.field)) {
		return node.field.some((branch: any) => evaluatePersistenceFilter(branch, row))
	}
	if (node.operator === EDataFilterOperator.And && Array.isArray(node.field)) {
		return node.field.every((branch: any) => evaluatePersistenceFilter(branch, row))
	}
	const [col, val] = Object.entries(node.field || {})[0] || []
	if (!col) return false
	if (node.operator === EDataFilterOperator.In) {
		return Array.isArray(val) && val.includes(row[col])
	}
	if (node.operator === EDataFilterOperator.Contains) {
		const stored = row[col]
		return Array.isArray(stored) && Array.isArray(val) && val.every((t: string) => stored.includes(t))
	}
	return false
}

describe('BUG-094: Blind-Index Token Write<->Query Parity & Scheme Versioning', () => {
	it('round-trips every writer path (reencryptDataset defaults, computeWriteBlindIndex, CSearchIndex) through rewriteEncryptedFilters for ==, in, and contains across single- and multi-kid keyrings', async () => {
		const aesV1 = await createAesKey()
		const aesV2 = await createAesKey()
		const hmacRetired = await createHmacKey()
		const hmacV1 = await createHmacKey()
		const hmacV2 = await createHmacKey()

		const singleKeyringV1: IBlindIndexKeyring = {
			activeKid: 'bidx-v1',
			keys: { 'bidx-v1': { key: hmacV1, status: 'active' } }
		}
		const singleKeyringV2: IBlindIndexKeyring = {
			activeKid: 'bidx-v2',
			keys: { 'bidx-v2': { key: hmacV2, status: 'active' } }
		}
		const multiKeyring: IBlindIndexKeyring = {
			activeKid: 'bidx-v2',
			keys: {
				'bidx-v0': { key: hmacRetired, status: 'retired' },
				'bidx-v1': { key: hmacV1, status: 'search-only' },
				'bidx-v2': { key: hmacV2, status: 'active' }
			}
		}

		const cipherV1 = new CWebCryptoEncryptionProvider(aesV1, { kid: 'v1' })

		// Row 1: written by reencryptDataset with defaults (under v1)
		const rawRow1 = await cipherV1.encrypt(
			{ id: 'r1', email: 'alice@securesuite.io', name: 'Elena Rostova', updatedAt: 1 },
			{ fields: ['email', 'name'] }
		)
		const dbRows: Record<string, any> = {}
		await reencryptDataset({
			targetKid: 'v2',
			keyring: { v1: aesV1, v2: aesV2 },
			encryptedFields: ['email', 'name'],
			trigramFields: ['name'],
			blindIndex: { fields: ['email'], keyring: singleKeyringV1, version: 'v1' },
			fetchBatch: async () => ({ rows: [rawRow1], totalCount: 1 }),
			updateRow: async (id, patch) => {
				dbRows[String(id)] = { ...rawRow1, ...patch }
				return true
			}
		})

		// Row 2: written directly via CKeyManager.computeWriteBlindIndex recipe (under v2)
		const recipeTrigrams = await Promise.all(
			['mar', 'arc', 'rcu', 'cus'].map(tri =>
				CKeyManager.computeWriteBlindIndex(tri, singleKeyringV2, { field: 'name', type: 'tri' })
			)
		)
		dbRows['r2'] = {
			id: 'r2',
			email_bidx: await CKeyManager.computeWriteBlindIndex('marcus@securesuite.io', singleKeyringV2, {
				field: 'email',
				type: 'eq'
			}),
			name_trigrams: recipeTrigrams
		}

		// Row 3: written via CSearchIndex (under v1)
		const searchIndex = new CSearchIndex(hmacV1, ['email', 'name'])
		dbRows['r3'] = {
			id: 'r3',
			email_bidx: await searchIndex.computeToken('sophia@securesuite.io', 'email'),
			name_trigrams: Array.from(await searchIndex.computeTrigramTokens('Sophia Loren', 'name'))
		}

		// Retired-key row: must NOT match multiKeyring queries
		dbRows['r4'] = {
			id: 'r4',
			email_bidx: await CKeyManager.computeBlindIndex('retired@securesuite.io', hmacRetired, {
				field: 'email',
				type: 'eq'
			}),
			name_trigrams: [
				await CKeyManager.computeBlindIndex('ret', hmacRetired, { field: 'name', type: 'tri' })
			]
		}

		const rows = Object.values(dbRows)

		// Single-kid ==
		const singleEq = await rewriteEncryptedFilters(
			{ operator: EDataFilterOperator.Equal, field: { email: 'alice@securesuite.io' }, active: true },
			{ blindIndexFields: { email: { keyring: singleKeyringV1, column: 'email_bidx' } } }
		)
		expect(rows.filter(r => evaluatePersistenceFilter(singleEq.filters, r)).map(r => r.id)).toEqual(['r1'])

		// Multi-kid == (finds both v1 and v2 rows, excludes retired)
		for (const [email, expectedId] of [
			['alice@securesuite.io', 'r1'],
			['marcus@securesuite.io', 'r2'],
			['sophia@securesuite.io', 'r3']
		] as const) {
			const q = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Equal, field: { email }, active: true },
				{ blindIndexFields: { email: { keyring: multiKeyring, column: 'email_bidx' } } }
			)
			expect(rows.filter(r => evaluatePersistenceFilter(q.filters, r)).map(r => r.id)).toEqual([expectedId])
		}
		const retiredEq = await rewriteEncryptedFilters(
			{ operator: EDataFilterOperator.Equal, field: { email: 'retired@securesuite.io' }, active: true },
			{ blindIndexFields: { email: { keyring: multiKeyring, column: 'email_bidx' } } }
		)
		expect(rows.filter(r => evaluatePersistenceFilter(retiredEq.filters, r))).toEqual([])

		// Multi-kid IN
		const multiIn = await rewriteEncryptedFilters(
			{
				operator: EDataFilterOperator.In,
				field: { email: ['alice@securesuite.io', 'marcus@securesuite.io', 'sophia@securesuite.io'] },
				active: true
			},
			{ blindIndexFields: { email: { keyring: multiKeyring, column: 'email_bidx' } } }
		)
		expect(rows.filter(r => evaluatePersistenceFilter(multiIn.filters, r)).map(r => r.id)).toEqual(['r1', 'r2', 'r3'])

		// Single-kid contains
		const singleContains = await rewriteEncryptedFilters(
			{ operator: EDataFilterOperator.Contains, field: { name: 'Elena' }, active: true },
			{ trigramFields: { name: { keyring: singleKeyringV1, column: 'name_trigrams' } } }
		)
		expect(rows.filter(r => evaluatePersistenceFilter(singleContains.filters, r)).map(r => r.id)).toEqual(['r1'])

		// Multi-kid contains across all three writer paths
		for (const [query, expectedId] of [
			['Rostova', 'r1'],
			['Marcus', 'r2'],
			['Sophia', 'r3']
		] as const) {
			const q = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Contains, field: { name: query }, active: true },
				{ trigramFields: { name: { keyring: multiKeyring, column: 'name_trigrams' } } }
			)
			expect(rows.filter(r => evaluatePersistenceFilter(q.filters, r)).map(r => r.id)).toEqual([expectedId])
		}
	})

	it('maintains write<->query parity under locale: tr, asciiFold, and custom normalizer + normalizerId', async () => {
		const aesV1 = await createAesKey()
		const aesV2 = await createAesKey()
		const hmac = await createHmacKey()
		const keyring: IBlindIndexKeyring = {
			activeKid: 'k1',
			keys: { k1: { key: hmac, status: 'active' } }
		}
		const cipherV1 = new CWebCryptoEncryptionProvider(aesV1, { kid: 'v1' })

		// 1. Turkish locale ('IŞIK' -> 'ışık')
		const trRow = await cipherV1.encrypt({ id: 1, city: 'IŞIK', updatedAt: 1 }, { fields: ['city'] })
		const trBatch = await reencryptBatch([trRow], {
			targetKid: 'v2',
			keyring: { v1: aesV1, v2: aesV2 },
			encryptedFields: ['city'],
			trigramFields: ['city'],
			locale: 'tr',
			blindIndex: { fields: ['city'], keyring, version: 'v1' }
		})
		const trPatch = trBatch.rows[0].patch as any

		const trEq = await rewriteEncryptedFilters(
			{ operator: EDataFilterOperator.Equal, field: { city: 'ışık' }, active: true },
			{ locale: 'tr', blindIndexFields: { city: keyring } }
		)
		expect((trEq.filters as any).field.city_bidx).toContain(trPatch.city_bidx)

		const trTri = await rewriteEncryptedFilters(
			{ operator: EDataFilterOperator.Contains, field: { city: 'IŞI' }, active: true },
			{ locale: 'tr', trigramFields: { city: keyring } }
		)
		for (const tok of (trTri.filters as any).field.city_trigrams) {
			expect(trPatch.city_trigrams).toContain(tok)
		}

		// 2. asciiFold + custom normalizer
		const collapseSpaces = (s: string) => s.replace(/\s+/g, '')
		const foldRow = await cipherV1.encrypt({ id: 2, surname: 'Çelik  Oğlu', updatedAt: 1 }, { fields: ['surname'] })
		const foldBatch = await reencryptBatch([foldRow], {
			targetKid: 'v2',
			keyring: { v1: aesV1, v2: aesV2 },
			encryptedFields: ['surname'],
			asciiFold: true,
			normalizer: collapseSpaces,
			normalizerId: 'strip-spaces-v1',
			blindIndex: { fields: ['surname'], keyring, version: 'v1' }
		})
		const foldPatch = foldBatch.rows[0].patch as any

		const foldEq = await rewriteEncryptedFilters(
			{ operator: EDataFilterOperator.Equal, field: { surname: 'celik oglu' }, active: true },
			{
				asciiFold: true,
				normalizer: collapseSpaces,
				normalizerId: 'strip-spaces-v1',
				blindIndexFields: { surname: keyring }
			}
		)
		expect((foldEq.filters as any).field.surname_bidx).toContain(foldPatch.surname_bidx)
	})

	it('enforces field+type domain separation by default in reencryptBatch and supports explicit legacyUnscopedTokens opt-out', async () => {
		const aesV1 = await createAesKey()
		const aesV2 = await createAesKey()
		const hmac = await createHmacKey()
		const keyring: IBlindIndexKeyring = {
			activeKid: 'k1',
			keys: { k1: { key: hmac, status: 'active' } }
		}
		const cipherV1 = new CWebCryptoEncryptionProvider(aesV1, { kid: 'v1' })
		const row = await cipherV1.encrypt(
			{ id: 1, email: 'same@corp.io', backup_email: 'same@corp.io', updatedAt: 1 },
			{ fields: ['email', 'backup_email'] }
		)

		// Passing legacy domainSeparation: false does NOT disable domain separation; only legacyUnscopedTokens opts out
		const defaultRes = await reencryptBatch([row], {
			targetKid: 'v2',
			keyring: { v1: aesV1, v2: aesV2 },
			encryptedFields: ['email', 'backup_email'],
			blindIndex: { fields: ['email', 'backup_email'], keyring, domainSeparation: false, version: 'v1' }
		})
		const defaultPatch = defaultRes.rows[0].patch as any
		expect(defaultPatch.email_bidx).not.toBe(defaultPatch.backup_email_bidx)

		// Explicit legacyUnscopedTokens opt-out
		const legacyRes = await reencryptBatch([row], {
			targetKid: 'v2',
			keyring: { v1: aesV1, v2: aesV2 },
			encryptedFields: ['email', 'backup_email'],
			blindIndex: { fields: ['email', 'backup_email'], keyring, legacyUnscopedTokens: true, version: 'v1' }
		})
		const legacyPatch = legacyRes.rows[0].patch as any
		expect(legacyPatch.email_bidx).toBe(legacyPatch.backup_email_bidx)

		// Rewriter excludes legacy unscoped tokens by default, and matches when allowLegacyUnscopedTokens: true
		const strictQuery = await rewriteEncryptedFilters(
			{ operator: EDataFilterOperator.Equal, field: { email: 'same@corp.io' }, active: true },
			{ blindIndexFields: { email: keyring } }
		)
		expect((strictQuery.filters as any).field.email_bidx).not.toContain(legacyPatch.email_bidx)

		const compatQuery = await rewriteEncryptedFilters(
			{ operator: EDataFilterOperator.Equal, field: { email: 'same@corp.io' }, active: true },
			{ blindIndexFields: { email: keyring }, allowLegacyUnscopedTokens: true }
		)
		expect((compatQuery.filters as any).field.email_bidx).toContain(defaultPatch.email_bidx)
		expect((compatQuery.filters as any).field.email_bidx).toContain(legacyPatch.email_bidx)
	})

	it('queries versioned tokens (version/versionTag + previousVersions) written by migration tool and CSearchIndex', async () => {
		const aesV1 = await createAesKey()
		const aesV2 = await createAesKey()
		const hmac = await createHmacKey()
		const keyring: IBlindIndexKeyring = {
			activeKid: 'k1',
			keys: { k1: { key: hmac, status: 'active' } }
		}
		const cipherV1 = new CWebCryptoEncryptionProvider(aesV1, { kid: 'v1' })

		// Row migrated with v2:<hex>
		const rowV2 = await cipherV1.encrypt(
			{ id: 'r-v2', email: 'v2user@corp.io', name: 'Veronica', updatedAt: 1 },
			{ fields: ['email', 'name'] }
		)
		const resV2 = await reencryptBatch([rowV2], {
			targetKid: 'v2',
			keyring: { v1: aesV1, v2: aesV2 },
			encryptedFields: ['email', 'name'],
			trigramFields: ['name'],
			blindIndex: { fields: ['email'], keyring, version: 'v2', versionTag: true, persistScheme: true }
		})
		const storedV2 = { ...rowV2, ...resV2.rows[0].patch } as any
		expect(storedV2.email_bidx).toMatch(/^v2:[a-f0-9]{64}$/)
		expect(storedV2.email_bidx_version).toBe('v2')
		expect(storedV2.name_trigrams[0]).toMatch(/^v2:[a-f0-9]{64}$/)
		expect(storedV2.name_trigrams_version).toBe('v2')
		expect(storedV2.email_bidx_scheme).toBe(computeBlindIndexSchemeId({}))

		// CSearchIndex ingests precomputed versioned tokens cleanly
		const csIndex = new CSearchIndex(hmac, ['email', 'name'], { version: 'v2', versionTag: true })
		await csIndex.indexRow(storedV2)
		expect(await csIndex.evaluateField(EDataFilterOperator.Equal, storedV2, 'email', 'v2user@corp.io')).toBe(true)
		expect(await csIndex.evaluateField(EDataFilterOperator.Contains, storedV2, 'name', 'eron')).toBe(true)

		// Historical v1:<hex> row and unversioned <hex> row
		const storedV1 = {
			id: 'r-v1',
			email_bidx: await CKeyManager.computeWriteBlindIndex('v1user@corp.io', keyring, {
				field: 'email',
				type: 'eq',
				version: 'v1',
				versionTag: true
			}),
			name_trigrams: await Promise.all(
				['val', 'ale', 'ler'].map(t =>
					CKeyManager.computeWriteBlindIndex(t, keyring, {
						field: 'name',
						type: 'tri',
						version: 'v1',
						versionTag: true
					})
				)
			)
		}
		const storedUnversioned = {
			id: 'r-unv',
			email_bidx: await CKeyManager.computeWriteBlindIndex('legacy@corp.io', keyring, {
				field: 'email',
				type: 'eq'
			}),
			name_trigrams: await Promise.all(
				['leg', 'ega', 'gac', 'acy'].map(t =>
					CKeyManager.computeWriteBlindIndex(t, keyring, { field: 'name', type: 'tri' })
				)
			)
		}
		const dataset = [storedV2, storedV1, storedUnversioned]

		// Query configured only for v2 matches v2, misses v1/unversioned
		const qOnlyV2 = await rewriteEncryptedFilters(
			{ operator: EDataFilterOperator.Equal, field: { email: 'v2user@corp.io' }, active: true },
			{ blindIndexFields: { email: keyring }, version: 'v2', versionTag: true }
		)
		expect(dataset.filter(r => evaluatePersistenceFilter(qOnlyV2.filters, r)).map(r => r.id)).toEqual(['r-v2'])

		// Query with previousVersions: ['v1', 'unversioned'] finds all three eras for eq and contains
		for (const [email, expectedId] of [
			['v2user@corp.io', 'r-v2'],
			['v1user@corp.io', 'r-v1'],
			['legacy@corp.io', 'r-unv']
		] as const) {
			const q = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Equal, field: { email }, active: true },
				{
					blindIndexFields: { email: keyring },
					version: 'v2',
					versionTag: true,
					previousVersions: ['v1', 'unversioned']
				}
			)
			expect(dataset.filter(r => evaluatePersistenceFilter(q.filters, r)).map(r => r.id)).toEqual([expectedId])
		}

		for (const [substr, expectedId] of [
			['ero', 'r-v2'],
			['val', 'r-v1'],
			['ega', 'r-unv']
		] as const) {
			const q = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Contains, field: { name: substr }, active: true },
				{
					trigramFields: { name: keyring },
					version: 'v2',
					versionTag: true,
					previousVersions: ['v1', 'unversioned']
				}
			)
			expect(dataset.filter(r => evaluatePersistenceFilter(q.filters, r)).map(r => r.id)).toEqual([expectedId])
		}
	})

	it('detects normalization/scope/framing drift via computeBlindIndexSchemeId and re-indexes stale rows in reencryptDataset without churning AES ciphertext', async () => {
		const aesV2 = await createAesKey()
		const hmac = await createHmacKey()
		const keyring: IBlindIndexKeyring = {
			activeKid: 'k1',
			keys: { k1: { key: hmac, status: 'active' } }
		}

		// Scheme ID changes on any normalization, scope, or framing change
		const baseScheme = computeBlindIndexSchemeId({})
		expect(computeBlindIndexSchemeId({ locale: 'tr' })).not.toBe(baseScheme)
		expect(computeBlindIndexSchemeId({ asciiFold: true })).not.toBe(baseScheme)
		expect(computeBlindIndexSchemeId({ normalizer: s => s, normalizerId: 'n1' })).not.toBe(
			computeBlindIndexSchemeId({ normalizer: s => s, normalizerId: 'n2' })
		)
		expect(computeBlindIndexSchemeId({ legacyUnscopedTokens: true })).not.toBe(baseScheme)
		expect(() => computeBlindIndexSchemeId({ framing: 'legacy-unframed' as any })).toThrow(/ERR_BIDX_UNSUPPORTED_FRAMING/)

		// Rewriter detects config mismatch when expectedTokenScheme is supplied
		const rewrittenOk = await rewriteEncryptedFilters(
			{ operator: EDataFilterOperator.Equal, field: { city: 'ankara' }, active: true },
			{ locale: 'tr', blindIndexFields: { city: keyring }, expectedTokenScheme: computeBlindIndexSchemeId({ locale: 'tr' }) }
		)
		expect(rewrittenOk.tokenSchemeId).toBe(computeBlindIndexSchemeId({ locale: 'tr' }))

		await expect(
			rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Equal, field: { city: 'ankara' }, active: true },
				{ locale: 'en', blindIndexFields: { city: keyring }, expectedTokenScheme: computeBlindIndexSchemeId({ locale: 'tr' }) }
			)
		).rejects.toThrow(/ERR_BIDX_SCHEME_MISMATCH/)

		// All 3 rows are ALREADY AES-encrypted under targetKid: 'v2'
		const cipherV2 = new CWebCryptoEncryptionProvider(aesV2, { kid: 'v2' })
		const enc1 = await cipherV2.encrypt({ id: 'stale-v1', city: 'IŞIK', updatedAt: 1 }, { fields: ['city'] })
		const enc2 = await cipherV2.encrypt({ id: 'stale-scheme', city: 'IŞIK', updatedAt: 1 }, { fields: ['city'] })
		const enc3 = await cipherV2.encrypt({ id: 'current-v2', city: 'IŞIK', updatedAt: 1 }, { fields: ['city'] })

		const trScheme = computeBlindIndexSchemeId({ locale: 'tr' })
		const currentTok = await CKeyManager.computeWriteBlindIndex('IŞIK', keyring, {
			field: 'city',
			type: 'eq',
			locale: 'tr',
			version: 'v2',
			versionTag: true
		})

		const table: Record<string, any> = {
			'stale-v1': {
				...enc1,
				city_bidx: 'v1:' + '0'.repeat(64),
				city_bidx_version: 'v1',
				city_bidx_scheme: trScheme
			},
			'stale-scheme': {
				...enc2,
				city_bidx: 'v2:' + '1'.repeat(64),
				city_bidx_version: 'v2',
				city_bidx_scheme: computeBlindIndexSchemeId({ locale: 'en' }) // drifted locale!
			},
			'current-v2': {
				...enc3,
				city_bidx: currentTok,
				city_bidx_version: 'v2',
				city_bidx_scheme: trScheme
			}
		}

		// 1. Targeted selection with staleTokenVersions: ['v1'] re-indexes ONLY stale-v1
		const patchesV1Only: Record<string, any> = {}
		const summaryV1Only = await reencryptDataset({
			targetKid: 'v2',
			keyring: { v2: aesV2 },
			encryptedFields: ['city'],
			locale: 'tr',
			staleTokenVersions: ['v1'],
			blindIndex: { fields: ['city'], keyring, version: 'v2', versionTag: true, persistScheme: true },
			fetchBatch: async () => ({ rows: Object.values(table), totalCount: 3 }),
			updateRow: async (id, patch) => {
				patchesV1Only[String(id)] = patch
				table[String(id)] = { ...table[String(id)], ...patch }
				return true
			}
		})
		expect(summaryV1Only.migratedRows).toBe(1)
		expect(summaryV1Only.skippedRows).toBe(2)
		expect(Object.keys(patchesV1Only)).toEqual(['stale-v1'])
		// AES envelope was NOT churned because kid was already targetKid!
		expect(patchesV1Only['stale-v1'].city).toBeUndefined()
		expect(patchesV1Only['stale-v1'].city_bidx).toBe(currentTok)

		// 2. Automatic version + scheme drift detection catches stale-scheme (requires explicit allowSameVersionReindex when repairing in-place under same version)
		const patchesAuto: Record<string, any> = {}
		const summaryAuto = await reencryptDataset({
			targetKid: 'v2',
			keyring: { v2: aesV2 },
			encryptedFields: ['city'],
			locale: 'tr',
			blindIndex: {
				fields: ['city'],
				keyring,
				version: 'v2',
				versionTag: true,
				persistScheme: true,
				allowSameVersionReindex: true
			},
			fetchBatch: async () => ({ rows: Object.values(table), totalCount: 3 }),
			updateRow: async (id, patch) => {
				patchesAuto[String(id)] = patch
				table[String(id)] = { ...table[String(id)], ...patch }
				return true
			}
		})
		expect(summaryAuto.migratedRows).toBe(1)
		expect(summaryAuto.skippedRows).toBe(2)
		expect(Object.keys(patchesAuto)).toEqual(['stale-scheme'])
		expect(patchesAuto['stale-scheme'].city_bidx).toBe(currentTok)
		expect(patchesAuto['stale-scheme'].city_bidx_scheme).toBe(trScheme)
	})

	it('forwards version, versionTag, previousVersions, normalizerId, allowLegacyUnscopedTokens, and expectedTokenScheme in buildEncryptedFilterRewriteOptions', async () => {
		const opts = await buildEncryptedFilterRewriteOptions({
			enabled: true,
			key: 'data-key-material-123456',
			hmacKey: 'hmac-key-material-123456',
			fields: ['email'],
			blindIndexFields: ['email'],
			locale: 'tr',
			normalizerId: 'tr-norm-v1',
			tokenVersion: 'v2',
			versionTag: true,
			previousVersions: ['v1'],
			allowLegacyUnscopedTokens: true,
			expectedTokenScheme: computeBlindIndexSchemeId({ locale: 'tr', normalizerId: 'tr-norm-v1' }),
			kdfIterations: 10_000
		})

		expect(opts).not.toBeNull()
		expect(opts!.version).toBe('v2')
		expect(opts!.versionTag).toBe(true)
		expect(opts!.previousVersions).toEqual(['v1'])
		expect(opts!.normalizerId).toBe('tr-norm-v1')
		expect(opts!.allowLegacyUnscopedTokens).toBe(true)
		expect(opts!.expectedTokenScheme).toBe(computeBlindIndexSchemeId({ locale: 'tr', normalizerId: 'tr-norm-v1' }))
	})
})
