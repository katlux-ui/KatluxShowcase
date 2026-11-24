import { describe, it, expect, beforeEach } from 'vitest'
import { CKeyManager, CMemoryKeyPinningStore } from '../../services/EncryptionProvider/index'

describe('Cryptographic Key Pinning Store — Attestation Rejection Matrix (TASK-038)', () => {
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
})

