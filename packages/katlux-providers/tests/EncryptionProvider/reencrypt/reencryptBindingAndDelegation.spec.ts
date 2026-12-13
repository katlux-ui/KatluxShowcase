import { describe, it, expect } from 'vitest'
import {
	reencryptBatch,
	reencryptDataset,
	CKeyManager,
	CWebCryptoEncryptionProvider,
	type IEncryptedPayload
} from '#providers/EncryptionProvider/index'
import { getSubtleCrypto } from '#providers/EncryptionProvider/cryptoUtils'
import { createAesKey, encryptValue } from '#providers/EncryptionProvider/reencryptDataset.fixtures'

describe('Migration Envelope Binding & Shared EncryptionProvider Delegation', () => {
	describe('1. Envelope AAD Binding Enforcement on Migration', () => {
		it('upgrades legacy aad: false envelopes to canonical AAD-bound envelopes when allowUnboundAadFallback is enabled', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const legacyUnbound = await encryptValue('legacy-aad-false-secret', keyV1, 'v1')
			const explicitAadFalse: IEncryptedPayload = { ...legacyUnbound, aad: false as unknown as boolean }

			const row = {
				id: 'REC-AAD-FALSE-1',
				tenantId: 'tenant-acme',
				secret: explicitAadFalse,
				updatedAt: 1
			}

			const result = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['secret'],
				baseAad: 'vault-v2',
				aadFields: ['tenantId'],
				allowUnboundAadFallback: true
			})

			expect(result.migratedCount).toBe(1)
			expect(result.failedRows).toHaveLength(0)

			const migratedEnv = result.rows[0].patch.secret as IEncryptedPayload
			expect(migratedEnv.kid).toBe('v2')
			expect(migratedEnv.aad).toBe(true)

			// Strict provider decryption with matching context succeeds without fallback
			const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })
			const migratedRow = { ...row, ...result.rows[0].patch }
			const decrypted = await providerV2.decrypt(migratedRow, {
				fields: ['secret'],
				baseAad: 'vault-v2',
				aadFields: ['tenantId'],
				strict: true
			})
			expect(decrypted.secret).toBe('legacy-aad-false-secret')

			// Anti-tamper: unbound decryption, swapped record ID, or modified tenantId must fail
			const subtle = getSubtleCrypto()
			await expect(
				subtle.decrypt(
					{ name: 'AES-GCM', iv: CKeyManager.fromBase64(migratedEnv.iv!) as BufferSource },
					keyV2,
					CKeyManager.fromBase64(migratedEnv.ciphertext) as BufferSource
				)
			).rejects.toThrow()
			await expect(
				providerV2.decrypt({ ...migratedRow, id: 'REC-OTHER' }, {
					fields: ['secret'],
					baseAad: 'vault-v2',
					aadFields: ['tenantId']
				})
			).rejects.toThrow()
			await expect(
				providerV2.decrypt({ ...migratedRow, tenantId: 'tenant-evil' }, {
					fields: ['secret'],
					baseAad: 'vault-v2',
					aadFields: ['tenantId']
				})
			).rejects.toThrow()
		})

		it('binds migrated legacy unbound envelopes using custom buildAad and rejects empty buildAad output', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const unbound = await encryptValue('custom-aad-upgrade', keyV1, 'v1')
			delete (unbound as Partial<IEncryptedPayload>).aad

			const row = { id: 'CUST-1', org: 'org-7', secret: unbound, updatedAt: 1 }

			// Positive: custom buildAad binds the migrated envelope
			const migrated = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['secret'],
				allowUnboundAadFallback: true,
				buildAad: (r, f) => `custom:${r.org}:${r.id}:${f}`
			})

			expect(migrated.migratedCount).toBe(1)
			const newEnv = migrated.rows[0].patch.secret as IEncryptedPayload
			expect(newEnv.kid).toBe('v2')
			expect(newEnv.aad).toBe(true)

			const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })
			expect(await providerV2.decrypt(newEnv, { aad: 'custom:org-7:CUST-1:secret', strict: true })).toBe('custom-aad-upgrade')
			await expect(providerV2.decrypt(newEnv, { aad: 'custom:org-8:CUST-1:secret' })).rejects.toThrow()
			await expect(providerV2.decrypt(newEnv)).rejects.toThrow()

			// Negative: empty buildAad must never silently produce an unbound envelope (even with allowUnboundAadFallback)
			await expect(
				reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret'],
					allowUnboundAadFallback: true,
					buildAad: () => ''
				})
			).rejects.toThrow(/ERR_AAD_VIOLATION/)

			await expect(
				reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret'],
					strict: true,
					buildAad: () => undefined
				})
			).rejects.toThrow(/ERR_STRICT_AAD_VIOLATION/)
		})

		it('upgrades unbound envelopes already on targetKid in-place and becomes idempotent on subsequent passes', async () => {
			const keyV2 = await createAesKey()
			const unboundOnTarget = await encryptValue('already-v2-but-unbound', keyV2, 'v2')
			delete (unboundOnTarget as Partial<IEncryptedPayload>).aad

			const row = { id: 'TARGET-UNBOUND-1', secret: unboundOnTarget, updatedAt: 1 }

			// First pass with allowUnboundAadFallback: true upgrades unbound targetKid envelope to AAD-bound
			const pass1 = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: { v2: keyV2 },
				encryptedFields: ['secret'],
				allowUnboundAadFallback: true
			})

			expect(pass1.migratedCount).toBe(1)
			expect(pass1.skippedCount).toBe(0)
			const upgradedEnv = pass1.rows[0].patch.secret as IEncryptedPayload
			expect(upgradedEnv.kid).toBe('v2')
			expect(upgradedEnv.aad).toBe(true)

			const upgradedRow = { ...row, ...pass1.rows[0].patch }
			const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })
			expect((await providerV2.decrypt(upgradedRow, { fields: ['secret'], strict: true })).secret).toBe('already-v2-but-unbound')

			// Second pass in strict mode (no fallback) skips 100% of upgraded rows (true idempotency)
			const pass2 = await reencryptBatch([upgradedRow], {
				targetKid: 'v2',
				keyring: { v2: keyV2 },
				encryptedFields: ['secret'],
				strict: true
			})
			expect(pass2.migratedCount).toBe(0)
			expect(pass2.skippedCount).toBe(1)
			expect(pass2.failedRows).toHaveLength(0)
		})

		it('binds recovered forged-targetKid unbound envelopes when recoverForgedTargetKid and allowUnboundAadFallback are set', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const unboundV1 = await encryptValue('forged-unbound-payload', keyV1, 'v1')
			const forgedRow = {
				id: 'FORGED-UNBOUND-1',
				secret: { ...unboundV1, kid: 'v2', aad: false as unknown as boolean },
				updatedAt: 1
			}

			const result = await reencryptBatch([forgedRow], {
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['secret'],
				recoverForgedTargetKid: true,
				allowUnboundAadFallback: true
			})

			expect(result.migratedCount).toBe(1)
			const recoveredEnv = result.rows[0].patch.secret as IEncryptedPayload
			expect(recoveredEnv.kid).toBe('v2')
			expect(recoveredEnv.aad).toBe(true)

			const providerV2 = new CWebCryptoEncryptionProvider(keyV2, { kid: 'v2', kdf: 'none' })
			const decrypted = await providerV2.decrypt({ ...forgedRow, ...result.rows[0].patch }, { fields: ['secret'], strict: true })
			expect(decrypted.secret).toBe('forged-unbound-payload')
		})

		it('upgrades a full legacy unbound dataset via reencryptDataset so a subsequent strict pass succeeds with 0 updates', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			let store = [
				{ id: 'U-1', secret: await encryptValue('alpha', keyV1, 'v1'), updatedAt: 1 },
				{ id: 'U-2', secret: { ...(await encryptValue('beta', keyV1, 'v1')), aad: false as unknown as boolean }, updatedAt: 1 },
				{ id: 'U-3', secret: await encryptValue('gamma', keyV2, 'v2'), updatedAt: 1 }
			]

			const pass1 = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['secret'],
				allowUnboundAadFallback: true,
				fetchBatch: async (cursor) => cursor === undefined ? { rows: store } : { rows: [] },
				updateRow: async (id, patch) => {
					store = store.map(r => r.id === id ? { ...r, ...patch } : r)
					return true
				}
			})

			expect(pass1.success).toBe(true)
			expect(pass1.migratedRows).toBe(3)
			expect(store.every(r => r.secret.kid === 'v2' && r.secret.aad === true)).toBe(true)

			// Strict verification pass without allowUnboundAadFallback verifies every bound envelope
			const pass2 = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: keyV1, v2: keyV2 },
				encryptedFields: ['secret'],
				strict: true,
				fetchBatch: async (cursor) => cursor === undefined ? { rows: store } : { rows: [] },
				updateRow: async () => true
			})

			expect(pass2.success).toBe(true)
			expect(pass2.migratedRows).toBe(0)
			expect(pass2.skippedRows).toBe(3)
			expect(pass2.failedRows).toHaveLength(0)
		})
	})

	describe('2. Shared EncryptionProvider Primitive Delegation in reencryptKeyring', () => {
		it('rejects invalid key types (options bags, JWK objects, numbers, empty strings, invalid async factories, non-32-byte buffers) via shared assertValidKeyMaterial', async () => {
			const validKey = await createAesKey()
			const provider = new CWebCryptoEncryptionProvider(validKey, { kid: 'v1', kdf: 'none' })
			const row = await provider.encrypt({ id: 'K-1', secret: 'val', updatedAt: 1 }, { fields: ['secret'] })

			const invalidKeyEntries: Array<{ label: string; value: unknown; pattern: RegExp }> = [
				{ label: 'options bag with algorithm', value: { algorithm: 'AES-GCM', key: 'secret' }, pattern: /ERR_INVALID_KEY_TYPE/ },
				{ label: 'options bag with key/kdf', value: { key: 'secret', kdf: 'pbkdf2' }, pattern: /ERR_INVALID_KEY_TYPE/ },
				{ label: 'JWK object', value: { kty: 'oct', k: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' }, pattern: /ERR_INVALID_KEY_TYPE/ },
				{ label: 'number', value: 12345, pattern: /ERR_INVALID_KEY_TYPE/ },
				{ label: 'Date instance', value: new Date(), pattern: /ERR_INVALID_KEY_TYPE/ },
				{ label: 'async factory returning options object', value: async () => ({ key: 'secret' }), pattern: /ERR_INVALID_KEY_TYPE/ },
				{ label: 'empty string passphrase', value: '   ', pattern: /cannot be empty/i },
				{ label: 'non-32-byte raw buffer', value: new Uint8Array(16).fill(1), pattern: /must be exactly 32 bytes/i }
			]

			for (const { value, pattern } of invalidKeyEntries) {
				await expect(
					reencryptBatch([row], {
						targetKid: 'v2',
						keyring: { v1: validKey, v2: value as any },
						encryptedFields: ['secret']
					})
				).rejects.toThrow(pattern)
			}
		})

		it('rejects kdf: "none" on write for string target passphrases and unsupported KDF strategies via shared assertKdfStrategyAllowed', async () => {
			const keyV1 = await createAesKey()
			const providerV1 = new CWebCryptoEncryptionProvider(keyV1, { kid: 'v1', kdf: 'none' })
			const row = await providerV1.encrypt({ id: 'KDF-1', secret: 'val', updatedAt: 1 }, { fields: ['secret'] })

			await expect(
				reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: 'target-passphrase' },
					encryptedFields: ['secret'],
					kdf: 'none'
				})
			).rejects.toThrow(/ERR_INSECURE_KDF/)

			await expect(
				reencryptBatch([row], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: 'target-passphrase' },
					encryptedFields: ['secret'],
					kdf: 'scrypt' as any
				})
			).rejects.toThrow(/Unsupported KDF strategy/)
		})

		it('enforces shared KDF salt and iteration floor policies even on envelopes already claiming targetKid', async () => {
			const badTargetRow = {
				id: 'KDF-TARGET-1',
				secret: {
					__encrypted: true,
					alg: 'AES-GCM',
					ciphertext: 'Y2lwaGVydGV4dA==',
					iv: CKeyManager.toBase64(CKeyManager.randomBytes(12)),
					kid: 'v2',
					kdf: 'pbkdf2',
					iter: 100
				} as IEncryptedPayload,
				updatedAt: 1
			}

			await expect(
				reencryptBatch([badTargetRow], {
					targetKid: 'v2',
					keyring: { v2: 'target-passphrase' },
					encryptedFields: ['secret'],
					kdfIterations: 1_000
				})
			).rejects.toThrow(/ERR_MISSING_KDF_SALT/)

			const lowIterTargetRow = {
				id: 'KDF-TARGET-2',
				secret: {
					...badTargetRow.secret,
					salt: CKeyManager.toBase64(CKeyManager.randomBytes(16)),
					iter: 500
				} as IEncryptedPayload,
				updatedAt: 1
			}

			await expect(
				reencryptBatch([lowIterTargetRow], {
					targetKid: 'v2',
					keyring: { v2: 'target-passphrase' },
					encryptedFields: ['secret'],
					kdfIterations: 1_000
				})
			).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
		})

		it('rejects envelopes with truncated detached GCM authentication tags via shared combineCiphertextAndTag', async () => {
			const keyV1 = await createAesKey()
			const keyV2 = await createAesKey()

			const truncatedTagRow = {
				id: 'TAG-TRUNC-1',
				secret: {
					__encrypted: true,
					alg: 'AES-GCM',
					ciphertext: CKeyManager.toBase64(new Uint8Array(16)),
					iv: CKeyManager.toBase64(CKeyManager.randomBytes(12)),
					tag: CKeyManager.toBase64(new Uint8Array(8)), // truncated 8-byte tag
					kid: 'v1',
					aad: true
				} as IEncryptedPayload,
				updatedAt: 1
			}

			await expect(
				reencryptBatch([truncatedTagRow], {
					targetKid: 'v2',
					keyring: { v1: keyV1, v2: keyV2 },
					encryptedFields: ['secret']
				})
			).rejects.toThrow(/Authentication tag must be exactly 16 bytes/)
		})
	})
})
