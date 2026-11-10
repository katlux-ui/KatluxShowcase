import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import {
	CKeyManager,
	CMemoryKeyPinningStore,
	CLocalStorageKeyPinningStore,
	CIndexedDBKeyPinningStore
} from './index'
import { KatluxIndexedDB } from '../CacheProvider/KatluxIndexedDB'
import type {
	IKeyPin,
	IKeyPinningStore,
	IKeyResetAttestation,
	ISignedKeyResetAttestation,
	IKeyPinChangeEvent
} from './types'

describe('Cryptographic Key Pinning Store (TOFU) & Reset Attestation Protocol (TASK-038)', () => {
	beforeEach(() => {
		if (typeof localStorage !== 'undefined') {
			localStorage.clear()
		}
		KatluxIndexedDB._reset()
	})

	// ── 1. Storage Adapters Shared Contract ──────────────────────────────────
	describe('Storage Adapters Shared Contract', () => {
		const storeFactories: Array<{ name: string; create: () => IKeyPinningStore }> = [
			{ name: 'CMemoryKeyPinningStore', create: () => new CMemoryKeyPinningStore() },
			{ name: 'CLocalStorageKeyPinningStore', create: () => new CLocalStorageKeyPinningStore('test-ns') },
			{ name: 'CIndexedDBKeyPinningStore', create: () => new CIndexedDBKeyPinningStore('test_pins') }
		]

		for (const { name, create } of storeFactories) {
			describe(name, () => {
				it('returns null when pin does not exist', async () => {
					const store = create()
					const pin = await store.get('alice')
					expect(pin).toBeNull()
				})

				it('establishes a new pin via compareAndSet with null expectedFingerprint', async () => {
					const store = create()
					const nextPin: IKeyPin = {
						entityId: 'alice',
						fingerprint: 'SHA256:fingerprint-1',
						pinnedAt: Date.now(),
						attestationSequence: 0
					}

					const success = await store.compareAndSet('alice', null, nextPin)
					expect(success).toBe(true)

					const fetched = await store.get('alice')
					expect(fetched).toEqual(nextPin)
				})

				it('refuses compareAndSet when expectedFingerprint does not match current state', async () => {
					const store = create()
					const pin1: IKeyPin = {
						entityId: 'bob',
						fingerprint: 'SHA256:fingerprint-original',
						pinnedAt: Date.now(),
						attestationSequence: 0
					}
					await store.compareAndSet('bob', null, pin1)

					// Expecting null when record exists should fail
					const pin2: IKeyPin = {
						entityId: 'bob',
						fingerprint: 'SHA256:fingerprint-new',
						pinnedAt: Date.now(),
						attestationSequence: 1
					}
					const failed1 = await store.compareAndSet('bob', null, pin2)
					expect(failed1).toBe(false)

					// Expecting wrong old fingerprint should fail
					const failed2 = await store.compareAndSet('bob', 'SHA256:wrong-old', pin2)
					expect(failed2).toBe(false)

					// Stored record remains unmodified
					const current = await store.get('bob')
					expect(current).toEqual(pin1)
				})

				it('successfully updates pin when expectedFingerprint matches', async () => {
					const store = create()
					const pin1: IKeyPin = {
						entityId: 'carol',
						fingerprint: 'SHA256:fp-1',
						pinnedAt: 1000,
						attestationSequence: 0
					}
					await store.compareAndSet('carol', null, pin1)

					const pin2: IKeyPin = {
						entityId: 'carol',
						fingerprint: 'SHA256:fp-2',
						pinnedAt: 2000,
						attestationSequence: 1
					}
					const updated = await store.compareAndSet('carol', 'SHA256:fp-1', pin2)
					expect(updated).toBe(true)

					const current = await store.get('carol')
					expect(current).toEqual(pin2)
				})

				it('deletes an individual pin record', async () => {
					const store = create()
					await store.compareAndSet('david', null, {
						entityId: 'david',
						fingerprint: 'SHA256:david-fp',
						pinnedAt: 1000,
						attestationSequence: 0
					})
					expect(await store.get('david')).not.toBeNull()

					await store.delete('david')
					expect(await store.get('david')).toBeNull()
				})

				it('clears all records in store', async () => {
					const store = create()
					await store.compareAndSet('u1', null, {
						entityId: 'u1',
						fingerprint: 'SHA256:fp-1',
						pinnedAt: 1000,
						attestationSequence: 0
					})
					await store.compareAndSet('u2', null, {
						entityId: 'u2',
						fingerprint: 'SHA256:fp-2',
						pinnedAt: 1000,
						attestationSequence: 0
					})

					await store.clear()
					expect(await store.get('u1')).toBeNull()
					expect(await store.get('u2')).toBeNull()
				})
			})
		}
	})

	// ── 2. Attestation Signing & Fingerprinting ──────────────────────────────
	describe('CKeyManager.signKeyResetAttestation', () => {
		it('creates a digitally signed attestation with ECDSA P-256', async () => {
			const authorityKeypair = await CKeyManager.generateSigningKeyPair('P-256', true)
			const authorityFp = await CKeyManager.getKeyFingerprint(authorityKeypair.publicKey)

			const now = Date.now()
			const signed = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'user-42',
					oldFingerprint: 'SHA256:old-key',
					newFingerprint: 'SHA256:new-key',
					sequence: 1,
					issuedAt: now,
					expiresAt: now + 86400000,
					reason: 'Lost device recovery'
				},
				authorityKeypair.privateKey,
				authorityKeypair.publicKey
			)

			expect(signed.attestation.version).toBe(1)
			expect(signed.attestation.entityId).toBe('user-42')
			expect(signed.attestation.oldFingerprint).toBe('SHA256:old-key')
			expect(signed.attestation.newFingerprint).toBe('SHA256:new-key')
			expect(signed.attestation.sequence).toBe(1)
			expect(signed.attestation.authorityFingerprint).toBe(authorityFp)
			expect(signed.attestation.reason).toBe('Lost device recovery')
			expect(typeof signed.signature).toBe('string')
			expect(signed.signature.length).toBeGreaterThan(20)

			// Signature must verify against authority public key
			const valid = await CKeyManager.verify(
				signed.attestation,
				signed.signature,
				authorityKeypair.publicKey
			)
			expect(valid).toBe(true)
		})

		it('derives authorityFingerprint automatically from extractable private key', async () => {
			const authorityKeypair = await CKeyManager.generateSigningKeyPair('P-256', true)
			const expectedFp = await CKeyManager.getKeyFingerprint(authorityKeypair.publicKey)

			const signed = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'user-42',
					oldFingerprint: 'SHA256:old-key',
					newFingerprint: 'SHA256:new-key',
					sequence: 1,
					expiresAt: Date.now() + 86400000
				},
				authorityKeypair.privateKey
			)

			expect(signed.attestation.authorityFingerprint).toBe(expectedFp)
		})

		it('validates required fields in signKeyResetAttestation', async () => {
			const authorityKeypair = await CKeyManager.generateSigningKeyPair('P-256', true)

			await expect(
				CKeyManager.signKeyResetAttestation(
					{ entityId: '', oldFingerprint: 'SHA256:old', newFingerprint: 'SHA256:new', sequence: 1, expiresAt: 100 },
					authorityKeypair.privateKey
				)
			).rejects.toThrow('requires a non-empty entityId')

			await expect(
				CKeyManager.signKeyResetAttestation(
					{ entityId: 'u1', oldFingerprint: '', newFingerprint: 'SHA256:new', sequence: 1, expiresAt: 100 },
					authorityKeypair.privateKey
				)
			).rejects.toThrow('requires a non-empty oldFingerprint')

			await expect(
				CKeyManager.signKeyResetAttestation(
					{ entityId: 'u1', oldFingerprint: 'SHA256:old', newFingerprint: '', sequence: 1, expiresAt: 100 },
					authorityKeypair.privateKey
				)
			).rejects.toThrow('requires a non-empty newFingerprint')

			await expect(
				CKeyManager.signKeyResetAttestation(
					{ entityId: 'u1', oldFingerprint: 'SHA256:old', newFingerprint: 'SHA256:new', sequence: 0, expiresAt: 100 },
					authorityKeypair.privateKey
				)
			).rejects.toThrow('requires a positive integer sequence')
		})
	})

	// ── 3. TOFU, Verification, and Legitimate Resets ──────────────────────────
	describe('CKeyManager.verifyAndPinKey', () => {
		it('establishes Trust-On-First-Use (TOFU) pin and emits audit event', async () => {
			const store = new CMemoryKeyPinningStore()
			const peerKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const authorityKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const peerFp = await CKeyManager.getKeyFingerprint(peerKeypair.publicKey)

			const auditEvents: IKeyPinChangeEvent[] = []
			const result = await CKeyManager.verifyAndPinKey('peer-alice', peerKeypair.publicKey, {
				store,
				trustedAuthorities: [authorityKeypair.publicKey],
				onPinChange: (e) => {
					auditEvents.push(e)
				}
			})

			expect(result.trusted).toBe(true)
			expect(result.firstUse).toBe(true)
			expect(result.fingerprint).toBe(peerFp)

			// Store verification
			const stored = await store.get('peer-alice')
			expect(stored?.entityId).toBe('peer-alice')
			expect(stored?.fingerprint).toBe(peerFp)
			expect(stored?.attestationSequence).toBe(0)

			// Audit event verification
			expect(auditEvents).toHaveLength(1)
			expect(auditEvents[0]).toMatchObject({
				entityId: 'peer-alice',
				previousFingerprint: null,
				newFingerprint: peerFp,
				sequence: 0,
				type: 'tofu'
			})
		})

		it('succeeds immediately when presented key matches current pin', async () => {
			const store = new CMemoryKeyPinningStore()
			const peerKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const authorityKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const peerFp = await CKeyManager.getKeyFingerprint(peerKeypair.publicKey)

			// Initial TOFU
			await CKeyManager.verifyAndPinKey('peer-bob', peerKeypair.publicKey, {
				store,
				trustedAuthorities: [authorityKeypair.publicKey]
			})

			// Second access with same key
			const auditEvents: IKeyPinChangeEvent[] = []
			const result = await CKeyManager.verifyAndPinKey('peer-bob', peerKeypair.publicKey, {
				store,
				trustedAuthorities: [authorityKeypair.publicKey],
				onPinChange: (e) => {
					auditEvents.push(e)
				}
			})

			expect(result.trusted).toBe(true)
			expect(result.firstUse).toBe(false)
			expect(result.fingerprint).toBe(peerFp)
			// onPinChange should NOT fire when pin is unchanged
			expect(auditEvents).toHaveLength(0)
		})

		it('throws ERR_KEY_PINNING_MISMATCH on MITM substituted key without attestation', async () => {
			const store = new CMemoryKeyPinningStore()
			const genuineKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const attackerKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const authorityKeypair = await CKeyManager.generateSigningKeyPair('P-256')

			// Initial contact establishes genuine pin
			await CKeyManager.verifyAndPinKey('peer-charlie', genuineKeypair.publicKey, {
				store,
				trustedAuthorities: [authorityKeypair.publicKey]
			})

			// Substituted key presented without attestation resolver
			await expect(
				CKeyManager.verifyAndPinKey('peer-charlie', attackerKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey]
				})
			).rejects.toThrow('ERR_KEY_PINNING_MISMATCH')

			// Substituted key presented with attestation resolver returning null
			await expect(
				CKeyManager.verifyAndPinKey('peer-charlie', attackerKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					fetchAttestation: async () => null
				})
			).rejects.toThrow('ERR_KEY_PINNING_MISMATCH')
		})

		it('accepts legitimate key replacement with valid signed attestation and increments sequence', async () => {
			const store = new CMemoryKeyPinningStore()
			const oldKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const newKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const authorityKeypair = await CKeyManager.generateSigningKeyPair('P-256')

			const oldFp = await CKeyManager.getKeyFingerprint(oldKeypair.publicKey)
			const newFp = await CKeyManager.getKeyFingerprint(newKeypair.publicKey)

			// Initial TOFU
			await CKeyManager.verifyAndPinKey('peer-david', oldKeypair.publicKey, {
				store,
				trustedAuthorities: [authorityKeypair.publicKey]
			})

			const now = Date.now()
			const signedAttestation = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'peer-david',
					oldFingerprint: oldFp,
					newFingerprint: newFp,
					sequence: 1,
					issuedAt: now - 1000,
					expiresAt: now + 3600000,
					reason: 'Rotated key after hardware replacement'
				},
				authorityKeypair.privateKey,
				authorityKeypair.publicKey
			)

			const auditEvents: IKeyPinChangeEvent[] = []
			const result = await CKeyManager.verifyAndPinKey('peer-david', newKeypair.publicKey, {
				store,
				trustedAuthorities: [authorityKeypair.publicKey],
				fetchAttestation: async () => signedAttestation,
				onPinChange: (e) => {
					auditEvents.push(e)
				},
				now
			})

			expect(result.trusted).toBe(true)
			expect(result.firstUse).toBe(false)
			expect(result.resetVerified).toBe(true)
			expect(result.fingerprint).toBe(newFp)

			// Verify store state updated
			const updatedPin = await store.get('peer-david')
			expect(updatedPin?.fingerprint).toBe(newFp)
			expect(updatedPin?.attestationSequence).toBe(1)

			// Verify audit event fired
			expect(auditEvents).toHaveLength(1)
			expect(auditEvents[0]).toMatchObject({
				entityId: 'peer-david',
				previousFingerprint: oldFp,
				newFingerprint: newFp,
				sequence: 1,
				type: 'attested_reset'
			})

			// Subsequent contact with new key succeeds directly
			const subsequent = await CKeyManager.verifyAndPinKey('peer-david', newKeypair.publicKey, {
				store,
				trustedAuthorities: [authorityKeypair.publicKey]
			})
			expect(subsequent.trusted).toBe(true)
		})
	})

	// ── 4. Comprehensive Rejection Matrix (One Test Each) ────────────────────
	describe('Attestation Rejection Matrix (Rule by Rule)', () => {
		let store: CMemoryKeyPinningStore
		let authorityKeypair: any
		let rogueAuthorityKeypair: any
		let oldKeypair: any
		let newKeypair: any
		let oldFp: string
		let newFp: string
		const fixedNow = 1700000000000

		beforeEach(async () => {
			store = new CMemoryKeyPinningStore()
			authorityKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			rogueAuthorityKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			oldKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			newKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			oldFp = await CKeyManager.getKeyFingerprint(oldKeypair.publicKey)
			newFp = await CKeyManager.getKeyFingerprint(newKeypair.publicKey)

			// Initial pin
			await store.compareAndSet('target-entity', null, {
				entityId: 'target-entity',
				fingerprint: oldFp,
				pinnedAt: fixedNow - 100000,
				attestationSequence: 2
			})
		})

		it('Rule 1a: Rejects untrusted authority fingerprint', async () => {
			const attestation = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'target-entity',
					oldFingerprint: oldFp,
					newFingerprint: newFp,
					sequence: 3,
					issuedAt: fixedNow,
					expiresAt: fixedNow + 3600000
				},
				rogueAuthorityKeypair.privateKey,
				rogueAuthorityKeypair.publicKey
			)

			await expect(
				CKeyManager.verifyAndPinKey('target-entity', newKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					fetchAttestation: async () => attestation,
					now: fixedNow
				})
			).rejects.toThrow('ERR_KEY_ATTESTATION_INVALID: Untrusted authority fingerprint')
		})

		it('Rule 1b: Rejects tampered signature', async () => {
			const attestation = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'target-entity',
					oldFingerprint: oldFp,
					newFingerprint: newFp,
					sequence: 3,
					issuedAt: fixedNow,
					expiresAt: fixedNow + 3600000
				},
				authorityKeypair.privateKey,
				authorityKeypair.publicKey
			)

			// Tamper with signature
			attestation.signature = attestation.signature.slice(0, -4) + 'AAAA'

			await expect(
				CKeyManager.verifyAndPinKey('target-entity', newKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					fetchAttestation: async () => attestation,
					now: fixedNow
				})
			).rejects.toThrow('ERR_KEY_ATTESTATION_INVALID: Digital signature verification failed')
		})

		it('Rule 2: Rejects wrong entityId', async () => {
			const attestation = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'different-entity',
					oldFingerprint: oldFp,
					newFingerprint: newFp,
					sequence: 3,
					issuedAt: fixedNow,
					expiresAt: fixedNow + 3600000
				},
				authorityKeypair.privateKey,
				authorityKeypair.publicKey
			)

			await expect(
				CKeyManager.verifyAndPinKey('target-entity', newKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					fetchAttestation: async () => attestation,
					now: fixedNow
				})
			).rejects.toThrow('ERR_KEY_ATTESTATION_INVALID: Attestation entityId "different-entity" does not match')
		})

		it('Rule 3: Rejects oldFingerprint mismatch (not equal to currently pinned fingerprint)', async () => {
			const attestation = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'target-entity',
					oldFingerprint: 'SHA256:stale-or-wrong-old-fingerprint',
					newFingerprint: newFp,
					sequence: 3,
					issuedAt: fixedNow,
					expiresAt: fixedNow + 3600000
				},
				authorityKeypair.privateKey,
				authorityKeypair.publicKey
			)

			await expect(
				CKeyManager.verifyAndPinKey('target-entity', newKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					fetchAttestation: async () => attestation,
					now: fixedNow
				})
			).rejects.toThrow('ERR_KEY_ATTESTATION_INVALID: Attestation oldFingerprint')
		})

		it('Rule 4: Rejects newFingerprint mismatch (not equal to presented key fingerprint)', async () => {
			const thirdKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const thirdFp = await CKeyManager.getKeyFingerprint(thirdKeypair.publicKey)

			const attestation = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'target-entity',
					oldFingerprint: oldFp,
					newFingerprint: thirdFp,
					sequence: 3,
					issuedAt: fixedNow,
					expiresAt: fixedNow + 3600000
				},
				authorityKeypair.privateKey,
				authorityKeypair.publicKey
			)

			await expect(
				CKeyManager.verifyAndPinKey('target-entity', newKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					fetchAttestation: async () => attestation,
					now: fixedNow
				})
			).rejects.toThrow('ERR_KEY_ATTESTATION_INVALID: Attestation newFingerprint')
		})

		it('Rule 5a: Rejects expired attestation', async () => {
			const expiredAttestation = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'target-entity',
					oldFingerprint: oldFp,
					newFingerprint: newFp,
					sequence: 3,
					issuedAt: fixedNow - 7200000,
					expiresAt: fixedNow - 3600000 // Expired 1 hour ago
				},
				authorityKeypair.privateKey,
				authorityKeypair.publicKey
			)

			await expect(
				CKeyManager.verifyAndPinKey('target-entity', newKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					fetchAttestation: async () => expiredAttestation,
					now: fixedNow,
					clockSkewMs: 300000 // 5 min skew
				})
			).rejects.toThrow('ERR_KEY_ATTESTATION_INVALID: Attestation has expired')
		})

		it('Rule 5b: Rejects not-yet-valid attestation (issued in the future beyond skew)', async () => {
			const futureAttestation = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'target-entity',
					oldFingerprint: oldFp,
					newFingerprint: newFp,
					sequence: 3,
					issuedAt: fixedNow + 3600000, // Issued 1 hour in future
					expiresAt: fixedNow + 7200000
				},
				authorityKeypair.privateKey,
				authorityKeypair.publicKey
			)

			await expect(
				CKeyManager.verifyAndPinKey('target-entity', newKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					fetchAttestation: async () => futureAttestation,
					now: fixedNow,
					clockSkewMs: 300000 // 5 min skew
				})
			).rejects.toThrow('ERR_KEY_ATTESTATION_INVALID: Attestation is not yet valid')
		})

		it('Rule 5c: Rejects attestation exceeding max expiration window', async () => {
			const longWindowAttestation = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'target-entity',
					oldFingerprint: oldFp,
					newFingerprint: newFp,
					sequence: 3,
					issuedAt: fixedNow,
					expiresAt: fixedNow + 30 * 86400000 // 30 days
				},
				authorityKeypair.privateKey,
				authorityKeypair.publicKey
			)

			await expect(
				CKeyManager.verifyAndPinKey('target-entity', newKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					fetchAttestation: async () => longWindowAttestation,
					now: fixedNow,
					maxExpirationWindowMs: 7 * 86400000 // 7 days max
				})
			).rejects.toThrow('ERR_KEY_ATTESTATION_INVALID: Attestation validity window')
		})

		it('Rule 6: Rejects replayed or lower sequence (rollback protection)', async () => {
			// Current pin sequence is 2. Attestation with sequence 2 must be rejected.
			const replayedAttestation = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'target-entity',
					oldFingerprint: oldFp,
					newFingerprint: newFp,
					sequence: 2,
					issuedAt: fixedNow,
					expiresAt: fixedNow + 3600000
				},
				authorityKeypair.privateKey,
				authorityKeypair.publicKey
			)

			await expect(
				CKeyManager.verifyAndPinKey('target-entity', newKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					fetchAttestation: async () => replayedAttestation,
					now: fixedNow
				})
			).rejects.toThrow('ERR_KEY_ATTESTATION_INVALID: Attestation sequence 2 must be strictly greater than current pin sequence 2')

			// Lower sequence 1 must also be rejected
			const lowerAttestation = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'target-entity',
					oldFingerprint: oldFp,
					newFingerprint: newFp,
					sequence: 1,
					issuedAt: fixedNow,
					expiresAt: fixedNow + 3600000
				},
				authorityKeypair.privateKey,
				authorityKeypair.publicKey
			)

			await expect(
				CKeyManager.verifyAndPinKey('target-entity', newKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					fetchAttestation: async () => lowerAttestation,
					now: fixedNow
				})
			).rejects.toThrow('ERR_KEY_ATTESTATION_INVALID: Attestation sequence 1 must be strictly greater than current pin sequence 2')
		})
	})

	// ── 5. Concurrency Race Condition Tests ──────────────────────────────────
	describe('Concurrency & Atomic compareAndSet', () => {
		it('two parallel verifyAndPinKey calls for the same entity produce exactly one TOFU pin', async () => {
			const store = new CMemoryKeyPinningStore()
			const peerKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const authorityKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const peerFp = await CKeyManager.getKeyFingerprint(peerKeypair.publicKey)

			let tofuEventCount = 0
			const onPinChange = (e: IKeyPinChangeEvent) => {
				if (e.type === 'tofu') tofuEventCount++
			}

			// Run both in parallel
			const [res1, res2] = await Promise.all([
				CKeyManager.verifyAndPinKey('race-entity', peerKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					onPinChange
				}),
				CKeyManager.verifyAndPinKey('race-entity', peerKeypair.publicKey, {
					store,
					trustedAuthorities: [authorityKeypair.publicKey],
					onPinChange
				})
			])

			// Both must be trusted
			expect(res1.trusted).toBe(true)
			expect(res2.trusted).toBe(true)
			expect(res1.fingerprint).toBe(peerFp)
			expect(res2.fingerprint).toBe(peerFp)

			// Exactly one must be firstUse: true, and the other firstUse: false
			const firstUseCount = (res1.firstUse ? 1 : 0) + (res2.firstUse ? 1 : 0)
			expect(firstUseCount).toBe(1)

			// Audit hook must have fired exactly once for the winner
			expect(tofuEventCount).toBe(1)
		})

		it('IndexedDB adapter executes compareAndSet atomically under race condition', async () => {
			const store = new CIndexedDBKeyPinningStore('race_pins')

			const pin1: IKeyPin = {
				entityId: 'idb-race',
				fingerprint: 'SHA256:fp-a',
				pinnedAt: 1000,
				attestationSequence: 0
			}
			const pin2: IKeyPin = {
				entityId: 'idb-race',
				fingerprint: 'SHA256:fp-b',
				pinnedAt: 1000,
				attestationSequence: 0
			}

			// Parallel compareAndSet with expectedFingerprint null
			const [won1, won2] = await Promise.all([
				store.compareAndSet('idb-race', null, pin1),
				store.compareAndSet('idb-race', null, pin2)
			])

			// Exactly one must win and write to DB
			expect(won1 !== won2).toBe(true)
			const winnerFp = won1 ? 'SHA256:fp-a' : 'SHA256:fp-b'

			const stored = await store.get('idb-race')
			expect(stored?.fingerprint).toBe(winnerFp)
		})
	})

	// ── 6. Passphrase Change Continuity (TASK-037) ───────────────────────────
	describe('Passphrase Change Continuity (TASK-037)', () => {
		it('user passphrase rekeying preserves public key and avoids key pin mismatch', async () => {
			const store = new CMemoryKeyPinningStore()
			const authorityKeypair = await CKeyManager.generateSigningKeyPair('P-256')

			// Setup user keypair
			const rsaKeypair = await CKeyManager.generateRSAKeyPair(2048, 'SHA-256', true)
			const ecdsaKeypair = await CKeyManager.generateSigningKeyPair('P-256', true)

			// Peer establishes TOFU pin for user's ECDSA signing public key
			const tofuResult = await CKeyManager.verifyAndPinKey('user-alice', ecdsaKeypair.publicKey, {
				store,
				trustedAuthorities: [authorityKeypair.publicKey]
			})
			expect(tofuResult.firstUse).toBe(true)
			const originalPinFp = tofuResult.fingerprint

			// User performs passphrase change via TASK-037 rekeyUserKeypair
			const initialSalt = CKeyManager.toBase64(CKeyManager.randomBytes(16))
			const initialPass = 'OldPassphrase123!'
			const initialKeys = await CKeyManager.deriveAuthAndEncryptionKeys(initialPass, initialSalt)

			const encRsa = await CKeyManager.encryptPayload(
				new Uint8Array(await crypto.subtle.exportKey('pkcs8', rsaKeypair.privateKey)),
				initialKeys.encryptionKey
			)
			const encEcdsa = await CKeyManager.encryptPayload(
				new Uint8Array(await crypto.subtle.exportKey('pkcs8', ecdsaKeypair.privateKey)),
				initialKeys.encryptionKey
			)

			const rekeyed = await CKeyManager.rekeyUserKeypair({
				encryptedPrivateKey: encRsa,
				encryptedSigningKey: encEcdsa,
				currentPassphrase: initialPass,
				newPassphrase: 'BrandNewStrongPassphrase456!',
				currentSalt: initialSalt,
				publicKeys: {
					encryption: rsaKeypair.publicKey,
					signing: ecdsaKeypair.publicKey
				}
			})

			expect(rekeyed.newSalt).toBeDefined()

			// Peer verifies user public key again:
			// Because public key remains identical, pin matches directly without needing attestation!
			const postRekeyResult = await CKeyManager.verifyAndPinKey('user-alice', ecdsaKeypair.publicKey, {
				store,
				trustedAuthorities: [authorityKeypair.publicKey]
			})

			expect(postRekeyResult.trusted).toBe(true)
			expect(postRekeyResult.firstUse).toBe(false)
			expect(postRekeyResult.fingerprint).toBe(originalPinFp)
		})
	})

	// ── 7. Flexible Trusted Authorities Formats ──────────────────────────────
	describe('Flexible Trusted Authorities Formats', () => {
		it('supports Map, Record, and Array with { key, fingerprint } objects', async () => {
			const store = new CMemoryKeyPinningStore()
			const authKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const authFp = await CKeyManager.getKeyFingerprint(authKeypair.publicKey)

			const oldKey = await CKeyManager.generateSigningKeyPair('P-256')
			const newKey = await CKeyManager.generateSigningKeyPair('P-256')
			const oldFp = await CKeyManager.getKeyFingerprint(oldKey.publicKey)
			const newFp = await CKeyManager.getKeyFingerprint(newKey.publicKey)

			await store.compareAndSet('user-flex', null, {
				entityId: 'user-flex',
				fingerprint: oldFp,
				pinnedAt: Date.now(),
				attestationSequence: 0
			})

			const attestation = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'user-flex',
					oldFingerprint: oldFp,
					newFingerprint: newFp,
					sequence: 1,
					expiresAt: Date.now() + 3600000
				},
				authKeypair.privateKey,
				authKeypair.publicKey
			)

			// 1. Map format
			const authMap = new Map<string, CryptoKey>()
			authMap.set(authFp, authKeypair.publicKey)
			const res1 = await CKeyManager.verifyAndPinKey('user-flex', newKey.publicKey, {
				store,
				trustedAuthorities: authMap,
				fetchAttestation: async () => attestation
			})
			expect(res1.trusted).toBe(true)

			// 2. Record format
			const authRecord: Record<string, CryptoKey> = { [authFp]: authKeypair.publicKey }
			const res2 = await CKeyManager.verifyAndPinKey('user-flex', newKey.publicKey, {
				store,
				trustedAuthorities: authRecord
			})
			expect(res2.trusted).toBe(true)

			// 3. Array of { key, fingerprint } objects
			const authArray = [{ key: authKeypair.publicKey, fingerprint: authFp }]
			const res3 = await CKeyManager.verifyAndPinKey('user-flex', newKey.publicKey, {
				store,
				trustedAuthorities: authArray
			})
			expect(res3.trusted).toBe(true)
		})

		it('supports CryptoKey, SPKI Uint8Array, and Base64 string public key inputs interchangeably', async () => {
			const store = new CMemoryKeyPinningStore()
			const authKeypair = await CKeyManager.generateSigningKeyPair('P-256')
			const peerKeypair = await CKeyManager.generateSigningKeyPair('P-256')

			// 1. TOFU with CryptoKey
			const res1 = await CKeyManager.verifyAndPinKey('poly-peer', peerKeypair.publicKey, {
				store,
				trustedAuthorities: [authKeypair.publicKey]
			})
			expect(res1.trusted).toBe(true)
			expect(res1.firstUse).toBe(true)

			// 2. Subsequent check with exported SPKI Uint8Array
			const spki = new Uint8Array(await crypto.subtle.exportKey('spki', peerKeypair.publicKey))
			const res2 = await CKeyManager.verifyAndPinKey('poly-peer', spki, {
				store,
				trustedAuthorities: [authKeypair.publicKey]
			})
			expect(res2.trusted).toBe(true)
			expect(res2.firstUse).toBe(false)
			expect(res2.fingerprint).toBe(res1.fingerprint)

			// 3. Subsequent check with Base64 string
			const b64 = CKeyManager.toBase64(spki)
			const res3 = await CKeyManager.verifyAndPinKey('poly-peer', b64, {
				store,
				trustedAuthorities: [authKeypair.publicKey]
			})
			expect(res3.trusted).toBe(true)
			expect(res3.firstUse).toBe(false)
			expect(res3.fingerprint).toBe(res1.fingerprint)
		})
	})
})
