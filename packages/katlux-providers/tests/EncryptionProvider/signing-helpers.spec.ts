import { describe, it, expect } from 'vitest'
import {
	CKeyManager,
	canonicalizeJson,
	type IAccessGrant,
	type ISignedGrant
} from '../../services/EncryptionProvider/index'

describe('Signing Helpers, Canonical JSON (JCS) & Access Grants (TASK-029-5)', () => {
	// ── 1. RFC 8785 Canonical JSON Serialization (canonicalizeJson) ───────────
	describe('canonicalizeJson', () => {
		it('deterministically sorts object keys by UTF-16 code units regardless of declaration order', () => {
			const obj1 = { z: 1, a: 2, m: 3, B: 4 }
			const obj2 = { a: 2, B: 4, z: 1, m: 3 }
			const obj3 = { B: 4, m: 3, a: 2, z: 1 }

			const res1 = canonicalizeJson(obj1)
			const res2 = canonicalizeJson(obj2)
			const res3 = canonicalizeJson(obj3)

			expect(res1).toBe(res2)
			expect(res2).toBe(res3)
			// "B" (ASCII 66) comes before "a" (97), "m" (109), "z" (122)
			expect(res1).toBe('{"B":4,"a":2,"m":3,"z":1}')
		})

		it('deterministically sorts deeply nested objects within objects and arrays', () => {
			const nested1 = {
				user: {
					role: 'admin',
					profile: {
						zip: 94107,
						city: 'San Francisco',
						address: '123 Market St'
					}
				},
				actions: [
					{ type: 'WRITE', target: 'table_a' },
					{ target: 'table_b', type: 'READ' }
				]
			}

			const nested2 = {
				actions: [
					{ target: 'table_a', type: 'WRITE' },
					{ type: 'READ', target: 'table_b' }
				],
				user: {
					profile: {
						address: '123 Market St',
						city: 'San Francisco',
						zip: 94107
					},
					role: 'admin'
				}
			}

			expect(canonicalizeJson(nested1)).toBe(canonicalizeJson(nested2))
		})

		it('omits undefined, symbol, and function values in objects and serializes them as null in arrays', () => {
			const sym = Symbol('test')
			const inputObj = {
				valid: 123,
				undef: undefined,
				func: () => {},
				symbolVal: sym,
				nested: {
					keep: true,
					drop: undefined
				}
			}

			expect(canonicalizeJson(inputObj)).toBe('{"nested":{"keep":true},"valid":123}')

			const inputArray = [1, undefined, () => {}, sym, 'text']
			expect(canonicalizeJson(inputArray)).toBe('[1,null,null,null,"text"]')
		})

		it('normalizes numbers, -0 to 0, and non-finite numbers to null', () => {
			expect(canonicalizeJson(-0)).toBe('0')
			expect(canonicalizeJson({ zero: -0 })).toBe('{"zero":0}')
			expect(canonicalizeJson(NaN)).toBe('null')
			expect(canonicalizeJson(Infinity)).toBe('null')
			expect(canonicalizeJson(-Infinity)).toBe('null')
			expect(canonicalizeJson([NaN, Infinity, -0, 42])).toBe('[null,null,0,42]')
		})

		it('supports objects with toJSON() methods like Date', () => {
			const date = new Date('2026-05-15T12:00:00.000Z')
			expect(canonicalizeJson({ timestamp: date })).toBe('{"timestamp":"2026-05-15T12:00:00.000Z"}')
		})

		it('throws TypeError on circular structures and BigInt', () => {
			const circular: any = { a: 1 }
			circular.self = circular

			expect(() => canonicalizeJson(circular)).toThrow(TypeError)
			expect(() => canonicalizeJson(100n)).toThrow(TypeError)
		})

		it('handles primitives and falsy values', () => {
			expect(canonicalizeJson(null)).toBe('null')
			expect(canonicalizeJson(false)).toBe('false')
			expect(canonicalizeJson(true)).toBe('true')
			expect(canonicalizeJson('')).toBe('""')
			expect(canonicalizeJson(0)).toBe('0')
			expect(canonicalizeJson(undefined)).toBe('')
		})
	})

	// ── 2. Key Generation & Fingerprinting (getKeyFingerprint) ────────────────
	describe('Key Generation & getKeyFingerprint', () => {
		it('generates valid ECDSA P-256 signing key pair', async () => {
			const keyPair = await CKeyManager.generateSigningKeyPair('P-256')
			expect(keyPair.publicKey).toBeDefined()
			expect(keyPair.privateKey).toBeDefined()
			expect(keyPair.publicKey.algorithm.name).toBe('ECDSA')
			expect((keyPair.publicKey.algorithm as any).namedCurve).toBe('P-256')
		})

		it('generates standardized, stable SHA-256 fingerprints formatted as SHA256:<base64url>', async () => {
			const keyPair = await CKeyManager.generateSigningKeyPair('P-256')
			const fp1 = await CKeyManager.getKeyFingerprint(keyPair.publicKey)
			const fp2 = await CKeyManager.getKeyFingerprint(keyPair.publicKey)

			expect(fp1).toMatch(/^SHA256:[A-Za-z0-9_-]+$/)
			// Must not contain standard base64 characters '+', '/', or trailing '='
			expect(fp1).not.toContain('+')
			expect(fp1).not.toContain('/')
			expect(fp1).not.toContain('=')
			// Deterministic
			expect(fp1).toBe(fp2)

			// Two different keys produce distinct fingerprints
			const otherPair = await CKeyManager.generateSigningKeyPair('P-256')
			const otherFp = await CKeyManager.getKeyFingerprint(otherPair.publicKey)
			expect(fp1).not.toBe(otherFp)
		})

		it('generates fingerprints for raw byte arrays and strings', async () => {
			const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])
			const fp = await CKeyManager.getKeyFingerprint(bytes)
			expect(fp).toMatch(/^SHA256:[A-Za-z0-9_-]+$/)

			const strFp = await CKeyManager.getKeyFingerprint('sample-public-key-string')
			expect(strFp).toMatch(/^SHA256:[A-Za-z0-9_-]+$/)
		})
	})

	// ── 3. Digital Signatures (sign & verify) ─────────────────────────────────
	describe('sign & verify', () => {
		it('passes round-trip signing and verification on string and binary data', async () => {
			const keyPair = await CKeyManager.generateSigningKeyPair('P-256')

			// Text string
			const message = 'The quick brown fox jumps over the lazy dog'
			const signature = await CKeyManager.sign(message, keyPair.privateKey)
			expect(typeof signature).toBe('string')

			const valid = await CKeyManager.verify(message, signature, keyPair.publicKey)
			expect(valid).toBe(true)

			// Binary Uint8Array
			const binary = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80])
			const binSig = await CKeyManager.sign(binary, keyPair.privateKey)
			const binValid = await CKeyManager.verify(binary, binSig, keyPair.publicKey)
			expect(binValid).toBe(true)
		})

		it('verifies complex objects regardless of property declaration order due to canonicalizeJson', async () => {
			const keyPair = await CKeyManager.generateSigningKeyPair('P-256')

			const originalObj = {
				accountId: 'acc-9988',
				roles: ['admin', 'billing'],
				meta: { version: 2, created: 1700000000 }
			}

			// Sign with original object
			const signature = await CKeyManager.sign(originalObj, keyPair.privateKey)

			// Verify with object having swapped property orders
			const reorderedObj = {
				meta: { created: 1700000000, version: 2 },
				roles: ['admin', 'billing'],
				accountId: 'acc-9988'
			}

			const valid = await CKeyManager.verify(reorderedObj, signature, keyPair.publicKey)
			expect(valid).toBe(true)
		})

		it('detects tampering and returns false when data or signature is altered', async () => {
			const keyPair = await CKeyManager.generateSigningKeyPair('P-256')
			const obj = { account: 'tenant-1', amount: 1000 }
			const signature = await CKeyManager.sign(obj, keyPair.privateKey)

			// Tampered amount
			const tampered = { account: 'tenant-1', amount: 9999 }
			const valid = await CKeyManager.verify(tampered, signature, keyPair.publicKey)
			expect(valid).toBe(false)

			// Tampered signature string
			const corruptedSig = signature.slice(0, -4) + 'AAAA'
			const validSig = await CKeyManager.verify(obj, corruptedSig, keyPair.publicKey)
			expect(validSig).toBe(false)

			// Malformed signature returns false without throwing unhandled exceptions
			expect(await CKeyManager.verify(obj, 'not-base64!', keyPair.publicKey)).toBe(false)
			expect(await CKeyManager.verify(obj, '', keyPair.publicKey)).toBe(false)
		})

		it('fails verification when verified against a different public key', async () => {
			const pair1 = await CKeyManager.generateSigningKeyPair('P-256')
			const pair2 = await CKeyManager.generateSigningKeyPair('P-256')

			const data = { token: 'secret-payload' }
			const sig = await CKeyManager.sign(data, pair1.privateKey)

			const validUnderWrongKey = await CKeyManager.verify(data, sig, pair2.publicKey)
			expect(validUnderWrongKey).toBe(false)
		})
	})

	// ── 4. Access Grant Signing & Verification (signGrant & verifyGrant) ─────
	describe('Access Grant Signing & Verification (signGrant & verifyGrant)', () => {
		it('signs and verifies a structured access grant end-to-end', async () => {
			const granterPair = await CKeyManager.generateSigningKeyPair('P-256')

			const grant: IAccessGrant = {
				grantId: 'grant-001',
				accountId: 'acct-enterprise-1',
				granteeUserId: 'user-bob-uuid',
				granterUserId: 'admin-alice-uuid',
				wrappedKey: 'base64WrappedKeyDataString123456789==',
				expiresAt: Date.now() + 3600000,
				permissions: ['read', 'write']
			}

			const signedGrant: ISignedGrant = await CKeyManager.signGrant(grant, granterPair.privateKey, granterPair.publicKey)

			expect(signedGrant.grant).toEqual(grant)
			expect(signedGrant.signature).toBeDefined()
			expect(signedGrant.fingerprint).toMatch(/^SHA256:[A-Za-z0-9_-]+$/)

			// Matches granter public key fingerprint
			const expectedFp = await CKeyManager.getKeyFingerprint(granterPair.publicKey)
			expect(signedGrant.fingerprint).toBe(expectedFp)

			// Verifies successfully against granter public key
			const isValid = await CKeyManager.verifyGrant(signedGrant, granterPair.publicKey)
			expect(isValid).toBe(true)
		})

		it('detects tampering on any grant field immediately', async () => {
			const granterPair = await CKeyManager.generateSigningKeyPair('P-256')

			const grant: IAccessGrant = {
				grantId: 'grant-002',
				accountId: 'acct-corp',
				granteeUserId: 'user-bob',
				granterUserId: 'admin-alice',
				wrappedKey: 'validWrappedKeyBytes==',
				permissions: ['read']
			}

			const signedGrant = await CKeyManager.signGrant(grant, granterPair.privateKey, granterPair.publicKey)

			// 1. Rogue admin attempts to tamper granteeUserId (assigning key to attacker)
			const tamperedGrantee = {
				...signedGrant,
				grant: { ...signedGrant.grant, granteeUserId: 'rogue-attacker-admin' }
			}
			expect(await CKeyManager.verifyGrant(tamperedGrantee, granterPair.publicKey)).toBe(false)

			// 2. Rogue admin attempts to replace wrappedKey with an unauthorized ciphertext
			const tamperedKey = {
				...signedGrant,
				grant: { ...signedGrant.grant, wrappedKey: 'forgedKeyCiphertext==' }
			}
			expect(await CKeyManager.verifyGrant(tamperedKey, granterPair.publicKey)).toBe(false)

			// 3. Rogue admin attempts to escalate permissions
			const tamperedPermissions = {
				...signedGrant,
				grant: { ...signedGrant.grant, permissions: ['read', 'write', 'admin', 'superuser'] }
			}
			expect(await CKeyManager.verifyGrant(tamperedPermissions, granterPair.publicKey)).toBe(false)

			// 4. Rogue admin attempts to change accountId
			const tamperedAccount = {
				...signedGrant,
				grant: { ...signedGrant.grant, accountId: 'victim-acct-2' }
			}
			expect(await CKeyManager.verifyGrant(tamperedAccount, granterPair.publicKey)).toBe(false)
		})

		it('defeats Key-Substitution Attack: rejects grant when granter public key is substituted', async () => {
			const legitimateAdmin = await CKeyManager.generateSigningKeyPair('P-256')
			const rogueAdmin = await CKeyManager.generateSigningKeyPair('P-256')

			const grant: IAccessGrant = {
				grantId: 'grant-003',
				accountId: 'acct-bank',
				granteeUserId: 'user-charlie',
				granterUserId: 'legitimate-admin',
				wrappedKey: 'secureWrappedADEK=='
			}

			// Signed by legitimate admin
			const signedGrant = await CKeyManager.signGrant(grant, legitimateAdmin.privateKey, legitimateAdmin.publicKey)

			// Database or server provides rogueAdmin.publicKey claiming it was signed by rogueAdmin
			const substitutedKeyResult = await CKeyManager.verifyGrant(signedGrant, rogueAdmin.publicKey)
			// Must fail because fingerprint check in verifyGrant rejects it immediately
			expect(substitutedKeyResult).toBe(false)
		})

		it('respects grant expiration when checkExpiry option is enabled', async () => {
			const admin = await CKeyManager.generateSigningKeyPair('P-256')

			const now = 1750000000000
			const expiredGrant: IAccessGrant = {
				grantId: 'grant-expired',
				accountId: 'acct-test',
				granteeUserId: 'user-david',
				granterUserId: 'admin-alice',
				wrappedKey: 'key==',
				expiresAt: now - 1000 // 1 second in the past
			}

			const signed = await CKeyManager.signGrant(expiredGrant, admin.privateKey, admin.publicKey)

			// Default cryptographic verification succeeds (signature and integrity valid)
			expect(await CKeyManager.verifyGrant(signed, admin.publicKey)).toBe(true)

			// Expiration check fails when checkExpiry: true
			expect(await CKeyManager.verifyGrant(signed, admin.publicKey, { checkExpiry: true, now })).toBe(false)

			// Valid grant with future expiration succeeds
			const activeGrant: IAccessGrant = {
				...expiredGrant,
				expiresAt: now + 50000
			}
			const signedActive = await CKeyManager.signGrant(activeGrant, admin.privateKey, admin.publicKey)
			expect(await CKeyManager.verifyGrant(signedActive, admin.publicKey, { checkExpiry: true, now })).toBe(true)
		})
	})
})
