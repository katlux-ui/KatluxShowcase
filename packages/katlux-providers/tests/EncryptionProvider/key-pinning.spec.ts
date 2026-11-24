import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import {
	CKeyManager,
	CMemoryKeyPinningStore,
	CLocalStorageKeyPinningStore,
	CIndexedDBKeyPinningStore
} from '../../services/EncryptionProvider/index'
import { KatluxIndexedDB } from '../../services/CacheProvider/KatluxIndexedDB'
import type {
	IKeyPin,
	IKeyPinningStore,
	IKeyPinChangeEvent
} from '../../services/EncryptionProvider/types'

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
})
