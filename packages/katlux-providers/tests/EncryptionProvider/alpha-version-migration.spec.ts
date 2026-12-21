import { describe, it, expect, vi } from 'vitest'
import {
	CKeyManager,
	CNodeCryptoEncryptionProvider,
	CWebCryptoAESCBCProvider,
	CWebCryptoEncryptionProvider,
	CRSAEncryptionProvider,
	CECDHEncryptionProvider,
	computeBlindIndexSchemeId,
	isFieldBlindIndexStale,
	reencryptBatch,
	reencryptDataset,
	rewriteEncryptedFilters,
	type IBlindIndexKeyring,
	type IEncryptedPayload
} from '#providers/EncryptionProvider/index'
import { getSubtleCrypto, textEncoder } from '#providers/EncryptionProvider/cryptoUtils'
import { EDataFilterOperator } from '#providers/types'
import { createAesKey, createHmacKey } from '#providers/EncryptionProvider/reencryptDataset.fixtures'

interface IAlphaFixtureRow {
	id: string
	alphaEra: 'v0.1' | 'v0.2' | 'v0.3'
	email: IEncryptedPayload
	secret: IEncryptedPayload
	email_bidx?: string
	email_bidx_version?: string
	email_bidx_scheme?: string
	email_trigrams?: string[]
	email_trigrams_version?: string
	email_trigrams_scheme?: string
	updatedAt: number
}

/**
 * Generates authentic previous-alpha envelope fixtures using real WebCrypto primitives
 * to mirror historical Katlux envelope shapes:
 * - v0.1: unbound AES-GCM with detached 16-byte tag, omitted kid/kdf/aad/aadScheme, unversioned bidx
 * - v0.2: PBKDF2 310,000 rounds, aad: false, no aadScheme, legacy-unframed bidx v1 + trigrams
 * - v0.3: PBKDF2 600,000 rounds, aad: true without aadScheme, lp1 bidx v2 + trigrams
 */
async function buildPreviousAlphaFixtures(params: {
	legacyPassphrase01: string
	legacyPassphrase02: string
	legacyPassphrase03: string
	hmacV1: CryptoKey
	hmacV2: CryptoKey
}): Promise<IAlphaFixtureRow[]> {
	const subtle = getSubtleCrypto()
	const iv01 = CKeyManager.randomBytes(12)

	// v0.1: raw SHA-256 passphrase key, detached 16-byte GCM tag, no kid/kdf/aad/aadScheme
	const sha256Hash = await subtle.digest('SHA-256', textEncoder.encode(params.legacyPassphrase01))
	const rawShaKey01 = await subtle.importKey('raw', sha256Hash, { name: 'AES-GCM' }, false, ['encrypt'])
	const encryptDetached01 = async (val: unknown): Promise<IEncryptedPayload> => {
		const iv = CKeyManager.randomBytes(12)
		const combined = new Uint8Array(
			await subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, rawShaKey01, textEncoder.encode(JSON.stringify(val)))
		)
		const ct = combined.slice(0, combined.length - 16)
		const tag = combined.slice(combined.length - 16)
		return {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ct),
			tag: CKeyManager.toBase64(tag),
			iv: CKeyManager.toBase64(iv),
			alg: 'AES-GCM'
		}
	}

	// v0.2: PBKDF2 with 310,000 iterations, explicit aad: false, no aadScheme
	const cipher02 = new CWebCryptoEncryptionProvider(params.legacyPassphrase02, {
		kid: 'alpha-0.2',
		kdf: 'pbkdf2',
		kdfIterations: 310_000
	})
	const email02 = await cipher02.encrypt('bob.v2@example.com')
	const secret02 = await cipher02.encrypt('v0.2-secret-value')
	email02.aad = false
	secret02.aad = false
	delete email02.aadScheme
	delete secret02.aadScheme

	// v0.3: PBKDF2 with 600,000 iterations, canonical field AAD (aad: true), no aadScheme yet
	const cipher03 = new CWebCryptoEncryptionProvider(params.legacyPassphrase03, {
		kid: 'alpha-0.3',
		kdf: 'pbkdf2',
		kdfIterations: 600_000
	})
	const encRow03 = await cipher03.encrypt(
		{ id: 'ROW-03', email: 'carol.v3@example.com', secret: 'v0.3-secret-value' },
		{ fields: ['email', 'secret'], baseAad: 'users' }
	)
	const email03 = { ...encRow03.email }
	const secret03 = { ...encRow03.secret }
	delete email03.aadScheme
	delete secret03.aadScheme

	const bidx03 = await CKeyManager.computeBlindIndex('carol.v3@example.com', params.hmacV2, {
		field: 'email',
		type: 'eq',
		version: 'v2',
		versionTag: 'v2'
	})
	const tri03 = await Promise.all(
		['car', 'aro', 'rol'].map(t =>
			CKeyManager.computeBlindIndex(t, params.hmacV2, {
				field: 'email',
				type: 'tri',
				version: 'v2',
				versionTag: 'v2'
			})
		)
	)
	const tri02 = await Promise.all(
		['bob', 'ob.', 'b.v'].map(t =>
			CKeyManager.computeBlindIndex(t, params.hmacV1, { field: 'email', type: 'tri' })
		)
	)

	void iv01
	return [
		{
			id: 'ROW-01',
			alphaEra: 'v0.1',
			email: await encryptDetached01('alice.v1@example.com'),
			secret: await encryptDetached01('v0.1-secret-value'),
			email_bidx: 'legacy-unversioned-hex-token-01',
			updatedAt: 10
		},
		{
			id: 'ROW-02',
			alphaEra: 'v0.2',
			email: email02,
			secret: secret02,
			email_bidx: await CKeyManager.computeBlindIndex('bob.v2@example.com', params.hmacV1, { field: 'email', type: 'eq' }),
			email_bidx_version: 'v1',
			email_bidx_scheme: 'legacy-unframed|scope=field-type|locale=default|asciiFold=0|norm=none',
			email_trigrams: tri02,
			email_trigrams_version: 'v1',
			email_trigrams_scheme: 'legacy-unframed|scope=field-type|locale=default|asciiFold=0|norm=none',
			updatedAt: 20
		},
		{
			id: 'ROW-03',
			alphaEra: 'v0.3',
			email: email03,
			secret: secret03,
			email_bidx: bidx03,
			email_bidx_version: 'v2',
			email_bidx_scheme: computeBlindIndexSchemeId({}),
			email_trigrams: tri03,
			email_trigrams_version: 'v2',
			email_trigrams_scheme: computeBlindIndexSchemeId({}),
			updatedAt: 30
		}
	]
}

describe('Encrypted Data Migration Across Katlux Alpha Versions', () => {
	describe('Envelope Metadata Completeness Across Providers', () => {
		it('records algorithm, key id, KDF parameters, aad flag, and aadScheme across symmetric and asymmetric providers', async () => {
			const passphrase = 'metadata-completeness-passphrase'
			const raw32 = CKeyManager.randomBytes(32)
			const webGcm = new CWebCryptoEncryptionProvider(passphrase, {
				kid: 'meta-web-v1',
				kdf: 'pbkdf2',
				kdfIterations: 2_000
			})
			const nodeGcm = new CNodeCryptoEncryptionProvider(passphrase, {
				kid: 'meta-node-v1',
				kdf: 'pbkdf2',
				kdfIterations: 2_000
			})
			const cbcProv = new CWebCryptoAESCBCProvider(passphrase, {
				kid: 'meta-cbc-v1',
				kdf: 'pbkdf2',
				kdfIterations: 2_000
			})
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsaProv = CRSAEncryptionProvider.create({ ...rsaPair, kid: 'meta-rsa-v1' })
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdhProv = CECDHEncryptionProvider.create({ ...ecdhPair, kid: 'meta-ecdh-v1' })

			// 1. Canonical field AAD across WebCrypto, NodeCrypto (async & sync), CBC, RSA, ECDH
			const webRec = await webGcm.encrypt({ id: '1', secret: 'alpha' }, { fields: ['secret'], baseAad: 'tenants' })
			expect(webRec.secret).toMatchObject({
				__encrypted: true,
				alg: 'AES-GCM',
				kid: 'meta-web-v1',
				kdf: 'PBKDF2',
				iter: 2_000,
				aad: true,
				aadScheme: 'canonical-field-v1'
			})
			expect(typeof webRec.secret.salt).toBe('string')

			const nodeRecSync = nodeGcm.encryptSync({ id: '1', secret: 'beta' }, { fields: ['secret'], baseAad: 'tenants' })
			expect(nodeRecSync.secret).toMatchObject({
				__encrypted: true,
				alg: 'AES-GCM',
				kid: 'meta-node-v1',
				kdf: 'PBKDF2',
				iter: 2_000,
				aad: true,
				aadScheme: 'canonical-field-v1'
			})

			const cbcRec = await cbcProv.encrypt({ id: '1', secret: 'gamma' }, { fields: ['secret'] })
			expect(cbcRec.secret).toMatchObject({
				__encrypted: true,
				alg: 'AES-CBC-256+HMAC-SHA-256',
				kid: 'meta-cbc-v1',
				kdf: 'PBKDF2',
				iter: 2_000,
				aad: true,
				aadScheme: 'canonical-field-v1'
			})

			const rsaRec = await rsaProv.encrypt({ id: '1', secret: 'delta' }, { fields: ['secret'] })
			expect(rsaRec.secret).toMatchObject({
				__encrypted: true,
				alg: 'RSA-OAEP-2048+AES-GCM-256',
				kid: 'meta-rsa-v1',
				aad: true,
				aadScheme: 'canonical-field-v1'
			})

			const ecdhRec = await ecdhProv.encrypt({ id: '1', secret: 'epsilon' }, { fields: ['secret'] })
			expect(ecdhRec.secret).toMatchObject({
				__encrypted: true,
				alg: 'ECDH-P-256+AES-GCM-256',
				kid: 'meta-ecdh-v1',
				aad: true,
				aadScheme: 'canonical-field-v1'
			})

			// 2. Request-context AAD scheme and explicit scalar AAD scheme
			const rawCipher = new CWebCryptoEncryptionProvider(raw32, { kid: 'meta-raw-v1', kdf: 'none' })
			const reqEnv = await rawCipher.encrypt({ ok: true }, {
				bindRequestContextAad: true,
				method: 'POST',
				url: 'https://api.example.com/v1/records'
			})
			expect(reqEnv.aad).toBe(true)
			expect(reqEnv.aadScheme).toBe('request-context-v1')

			const explicitEnv = await rawCipher.encrypt('scalar', { aad: 'custom-ctx:1' })
			expect(explicitEnv.aad).toBe(true)
			expect(explicitEnv.aadScheme).toBe('explicit')
		})
	})

	describe('Migrating Previous-Alpha Fixtures (v0.1, v0.2, v0.3 -> Current)', () => {
		const legacyPass01 = 'alpha-01-raw-sha-passphrase'
		const legacyPass02 = 'alpha-02-pbkdf2-310k-passphrase'
		const legacyPass03 = 'alpha-03-pbkdf2-600k-passphrase'
		const targetPass = 'current-target-passphrase-2026'

		it('validates mixed previous-alpha fixtures in dryRun: true without calling updateRow', async () => {
			const hmacV1 = await createHmacKey()
			const hmacV2 = await createHmacKey()
			const hmacV3 = await createHmacKey()
			const fixtures = await buildPreviousAlphaFixtures({
				legacyPassphrase01: legacyPass01,
				legacyPassphrase02: legacyPass02,
				legacyPassphrase03: legacyPass03,
				hmacV1,
				hmacV2
			})

			const blindKeyring: IBlindIndexKeyring = {
				activeKid: 'bidx-v3',
				keys: {
					'bidx-v1': { key: hmacV1, status: 'search-only', algorithm: 'HMAC' },
					'bidx-v2': { key: hmacV2, status: 'search-only', algorithm: 'HMAC' },
					'bidx-v3': { key: hmacV3, status: 'active', algorithm: 'HMAC' }
				}
			}

			const updateRowSpy = vi.fn().mockResolvedValue(true)

			const summary = await (globalThis as any).allowExpectedWarnings(() =>
				reencryptDataset({
					targetKid: 'k-current',
					keyring: {
						default: legacyPass01,
						'alpha-0.2': legacyPass02,
						'alpha-0.3': legacyPass03,
						'k-current': targetPass
					},
					kdfIterations: 2_000,
					encryptedFields: ['email', 'secret'],
					baseAad: 'users',
					allowUnboundAadFallback: true,
					blindIndex: {
						fields: ['email'],
						trigramFields: ['email'],
						keyring: blindKeyring,
						version: 'v3',
						versionTag: 'v3',
						persistScheme: true
					},
					staleTokenVersions: ['unversioned', 'v1', 'v2'],
					dryRun: true,
					batchSize: 2,
					fetchBatch: async (cursor, limit) => {
						const start = cursor !== undefined ? Number(cursor) : 0
						if (start >= fixtures.length) return { rows: [], nextCursor: undefined, totalCount: fixtures.length }
						const rows = fixtures.slice(start, start + limit)
						const nextCursor = start + limit < fixtures.length ? start + limit : undefined
						return { rows, nextCursor, totalCount: fixtures.length }
					},
					updateRow: updateRowSpy
				})
			)

			expect(summary.success).toBe(true)
			expect(summary.completed).toBe(true)
			expect(summary.scannedRows).toBe(3)
			expect(summary.migratedRows).toBe(3)
			expect(summary.skippedRows).toBe(0)
			expect(summary.failedRows).toEqual([])
			expect(updateRowSpy).not.toHaveBeenCalled()
		})

		it('migrates v0.1/v0.2/v0.3 fixtures with AbortSignal pause, cursor resume, CAS conflict retry, and blind-index re-tokenization', async () => {
			const hmacV1 = await createHmacKey()
			const hmacV2 = await createHmacKey()
			const hmacV3 = await createHmacKey()
			const fixtures = await buildPreviousAlphaFixtures({
				legacyPassphrase01: legacyPass01,
				legacyPassphrase02: legacyPass02,
				legacyPassphrase03: legacyPass03,
				hmacV1,
				hmacV2
			})

			// Mutable DB state cloned from fixtures
			const dbRows = fixtures.map(r => ({ ...r }))
			let injectedConflict = false
			const checkpoints: Array<{ cursor: string | number | undefined; scanned: number }> = []

			const blindKeyring: IBlindIndexKeyring = {
				activeKid: 'bidx-v3',
				keys: {
					'bidx-v1': { key: hmacV1, status: 'search-only', algorithm: 'HMAC' },
					'bidx-v2': { key: hmacV2, status: 'search-only', algorithm: 'HMAC' },
					'bidx-v3': { key: hmacV3, status: 'active', algorithm: 'HMAC' }
				}
			}

			const keyring = {
				default: legacyPass01,
				'alpha-0.2': legacyPass02,
				'alpha-0.3': legacyPass03,
				'k-current': targetPass
			}

			const abortController = new AbortController()
			let fetchCalls = 0

			// Phase 1: Process first batch (2 rows) and abort cleanly at batch boundary
			const phase1 = await (globalThis as any).allowExpectedWarnings(() =>
				reencryptDataset({
					targetKid: 'k-current',
					keyring,
					kdfIterations: 2_000,
					encryptedFields: ['email', 'secret'],
					baseAad: 'users',
					allowUnboundAadFallback: true,
					blindIndex: {
						fields: ['email'],
						trigramFields: ['email'],
						keyring: blindKeyring,
						version: 'v3',
						versionTag: 'v3',
						persistScheme: true
					},
					staleTokenVersions: ['unversioned', 'v1', 'v2'],
					batchSize: 2,
					versionField: 'updatedAt',
					signal: abortController.signal,
					fetchBatch: async (cursor, limit) => {
						fetchCalls++
						const start = cursor !== undefined ? Number(cursor) : 0
						const slice = dbRows.slice(start, start + limit).map(r => ({ ...r }))
						if (fetchCalls === 1) {
							abortController.abort()
						}
						const nextCursor = start + limit < dbRows.length ? start + limit : undefined
						return { rows: slice, nextCursor, totalCount: dbRows.length }
					},
					updateRow: async (rowId, patch, expectedVersion) => {
						const row = dbRows.find(r => r.id === rowId)
						if (!row || row.updatedAt !== expectedVersion) return false
						Object.assign(row, patch, { updatedAt: row.updatedAt + 1 })
						return true
					},
					onProgress: async (p) => {
						checkpoints.push({ cursor: p.checkpoint?.lastProcessedId, scanned: p.scannedRows })
					}
				})
			)

			expect(phase1.aborted).toBe(true)
			expect(phase1.completed).toBe(false)
			expect(phase1.scannedRows).toBe(2)
			expect(phase1.migratedRows).toBe(2)
			expect(phase1.lastProcessedCursor).toBe(2)
			expect(checkpoints).toEqual([{ cursor: 2, scanned: 2 }])

			// Phase 2: Resume from saved cursor; inject a CAS conflict on ROW-03 and resolve via refetchRow
			const phase2 = await (globalThis as any).allowExpectedWarnings(() =>
				reencryptDataset({
					targetKid: 'k-current',
					keyring,
					kdfIterations: 2_000,
					encryptedFields: ['email', 'secret'],
					baseAad: 'users',
					allowUnboundAadFallback: true,
					blindIndex: {
						fields: ['email'],
						trigramFields: ['email'],
						keyring: blindKeyring,
						version: 'v3',
						versionTag: 'v3',
						persistScheme: true
					},
					staleTokenVersions: ['unversioned', 'v1', 'v2'],
					cursor: checkpoints[0].cursor,
					batchSize: 2,
					versionField: 'updatedAt',
					maxRetries: 2,
					fetchBatch: async (cursor, limit) => {
						const start = cursor !== undefined ? Number(cursor) : 0
						if (start >= dbRows.length) return { rows: [], nextCursor: undefined, totalCount: dbRows.length }
						const slice = dbRows.slice(start, start + limit).map(r => ({ ...r }))
						const nextCursor = start + limit < dbRows.length ? start + limit : undefined
						return { rows: slice, nextCursor, totalCount: dbRows.length }
					},
					refetchRow: async (rowId) => {
						const fresh = dbRows.find(r => r.id === rowId)
						return fresh ? { ...fresh } : null
					},
					updateRow: async (rowId, patch, expectedVersion) => {
						const row = dbRows.find(r => r.id === rowId)
						if (!row) return false
						if (rowId === 'ROW-03' && !injectedConflict) {
							injectedConflict = true
							// Concurrent writer bumps version before migration commits
							row.updatedAt += 1
							return false
						}
						if (row.updatedAt !== expectedVersion) return false
						Object.assign(row, patch, { updatedAt: row.updatedAt + 1 })
						return true
					}
				})
			)

			expect(phase2.success).toBe(true)
			expect(phase2.completed).toBe(true)
			expect(phase2.scannedRows).toBe(1)
			expect(phase2.migratedRows).toBe(1)
			expect(phase2.conflictRows).toBe(0)
			expect(injectedConflict).toBe(true)

			// Verify every migrated row carries target metadata and decrypts cleanly with target provider
			const targetCipher = new CWebCryptoEncryptionProvider(targetPass, {
				kid: 'k-current',
				kdf: 'pbkdf2',
				kdfIterations: 2_000
			})
			const expectedScheme = computeBlindIndexSchemeId({})
			for (const row of dbRows) {
				expect(row.email).toMatchObject({
					__encrypted: true,
					alg: 'AES-GCM',
					kid: 'k-current',
					kdf: 'pbkdf2',
					iter: 2_000,
					aad: true,
					aadScheme: 'canonical-field-v1'
				})
				expect(row.secret).toMatchObject({
					__encrypted: true,
					alg: 'AES-GCM',
					kid: 'k-current',
					kdf: 'pbkdf2',
					iter: 2_000,
					aad: true,
					aadScheme: 'canonical-field-v1'
				})
				expect(row.email_bidx).toMatch(/^v3:[a-f0-9]{64}$/)
				expect(row.email_bidx_version).toBe('v3')
				expect(row.email_bidx_scheme).toBe(expectedScheme)
				expect(Array.isArray(row.email_trigrams)).toBe(true)
				expect(row.email_trigrams![0]).toMatch(/^v3:[a-f0-9]{64}$/)
				expect(row.email_trigrams_version).toBe('v3')
				expect(row.email_trigrams_scheme).toBe(expectedScheme)
				expect(
					isFieldBlindIndexStale(row, 'email', {
						targetKid: 'k-current',
						keyring,
						encryptedFields: ['email'],
						blindIndex: {
							fields: ['email'],
							trigramFields: ['email'],
							keyring: blindKeyring,
							version: 'v3',
							versionTag: 'v3',
							persistScheme: true
						}
					})
				).toBe(false)
			}

			const dec01 = await targetCipher.decrypt(dbRows[0], { fields: ['email', 'secret'], baseAad: 'users', strict: true })
			const dec02 = await targetCipher.decrypt(dbRows[1], { fields: ['email', 'secret'], baseAad: 'users', strict: true })
			const dec03 = await targetCipher.decrypt(dbRows[2], { fields: ['email', 'secret'], baseAad: 'users', strict: true })
			expect(dec01.email).toBe('alice.v1@example.com')
			expect(dec01.secret).toBe('v0.1-secret-value')
			expect(dec02.email).toBe('bob.v2@example.com')
			expect(dec02.secret).toBe('v0.2-secret-value')
			expect(dec03.email).toBe('carol.v3@example.com')
			expect(dec03.secret).toBe('v0.3-secret-value')

			// Verify blind-index queries match migrated v3 tokens via rewriteEncryptedFilters
			const rewritten = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Equal, field: { email: 'alice.v1@example.com' }, active: true },
				{
					blindIndexFields: {
						email: {
							column: 'email_bidx',
							keyring: blindKeyring,
							version: 'v3',
							versionTag: 'v3'
						}
					}
				}
			)
			const candidateTokens = ((rewritten.filters as { field: Record<string, unknown> }).field).email_bidx as string[]
			expect(candidateTokens).toContain(dbRows[0].email_bidx)

			// Phase 3: Re-running migration on already-migrated dataset is 100% idempotent
			const updateAfterMigration = vi.fn().mockResolvedValue(true)
			const idempotent = await reencryptDataset({
				targetKid: 'k-current',
				keyring,
				kdfIterations: 2_000,
				encryptedFields: ['email', 'secret'],
				baseAad: 'users',
				blindIndex: {
					fields: ['email'],
					trigramFields: ['email'],
					keyring: blindKeyring,
					version: 'v3',
					versionTag: 'v3',
					persistScheme: true
				},
				fetchBatch: async (cursor) => cursor === undefined ? { rows: dbRows, nextCursor: undefined } : { rows: [] },
				updateRow: updateAfterMigration
			})
			expect(idempotent.success).toBe(true)
			expect(idempotent.migratedRows).toBe(0)
			expect(idempotent.skippedRows).toBe(3)
			expect(updateAfterMigration).not.toHaveBeenCalled()
		})

		it('records conflictRows and returns success: false when CAS retry budget is exhausted, and rejects unbound legacy rows without fallback', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()
			const hmacV1 = await createHmacKey()
			const fixtures = await buildPreviousAlphaFixtures({
				legacyPassphrase01: legacyPass01,
				legacyPassphrase02: legacyPass02,
				legacyPassphrase03: legacyPass03,
				hmacV1,
				hmacV2: hmacV1
			})

			// Negative 1: Omitting allowUnboundAadFallback rejects unbound v0.1 / v0.2 fixtures
			await expect(
				reencryptBatch([fixtures[0]], {
					targetKid: 'v2',
					keyring: { default: legacyPass01, v2: keyV2 },
					encryptedFields: ['email', 'secret'],
					baseAad: 'users'
				})
			).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED|AAD/)

			// Negative 2: Exhausted CAS retries increment conflictRows
			const row03 = fixtures[2]
			const conflictSummary = await reencryptDataset({
				targetKid: 'v2',
				keyring: { 'alpha-0.3': legacyPass03, v2: keyV2 },
				encryptedFields: ['email'],
				baseAad: 'users',
				maxRetries: 1,
				versionField: 'updatedAt',
				fetchBatch: async (cursor) => cursor === undefined ? { rows: [row03], nextCursor: undefined } : { rows: [] },
				refetchRow: async () => ({ ...row03, updatedAt: row03.updatedAt + 1 }),
				updateRow: async () => false
			})

			expect(conflictSummary.success).toBe(false)
			expect(conflictSummary.conflictRows).toBe(1)
			expect(conflictSummary.migratedRows).toBe(0)

			// Negative 3: Missing legacy key raises ERR_REKEY_KEY_MISSING
			await expect(
				reencryptBatch([row03], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['email'],
					baseAad: 'users'
				})
			).rejects.toThrow(/ERR_REKEY_KEY_MISSING/)
		})
	})
})
