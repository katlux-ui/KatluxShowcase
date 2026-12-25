import { describe, it, expect, vi } from 'vitest'
import { CRSAEncryptionProvider } from '#providers/EncryptionProvider/CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from '#providers/EncryptionProvider/CECDHEncryptionProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { CMemoryKeyPinningStore } from '#providers/EncryptionProvider/CKeyPinningStore'
import { createEncryptionProvider } from '#providers/EncryptionProvider/encryptionFactory'
import { verifyAsymmetricEnvelopeSignature } from '#providers/EncryptionProvider/encryptionHelpers'
import { buildEncryptionContext } from '#providers/DataProvider/encryptionHelpers'
import { buildRequestEncryptionContext } from '#providers/RequestProvider/requestHelpers/requestIdentityHelpers'

describe('BUG-119: Key Pinning (TOFU) & Sender Signature Verification', () => {
	describe('CRSAEncryptionProvider TOFU Key Pinning', () => {
		it('pins recipient public key on first use, accepts matching key, and rejects mismatched key', async () => {
			const rsa1 = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsa2 = await CRSAEncryptionProvider.generateKeyPair(2048)
			const store = new CMemoryKeyPinningStore()
			const verifySpy = vi.spyOn(CKeyManager, 'verifyAndPinKey')

			const provider = new CRSAEncryptionProvider({
				publicKey: rsa1.publicKey,
				privateKey: rsa1.privateKey,
				pinningStore: store,
				pinEntityId: 'peer-rsa-1'
			})

			// 1. First use (TOFU)
			const enc1 = await provider.encrypt({ secret: 'alpha' })
			expect(verifySpy).toHaveBeenCalledTimes(1)
			const pin = await store.get('peer-rsa-1')
			expect(pin).not.toBeNull()
			expect(pin!.fingerprint).toBe(await CKeyManager.getKeyFingerprint(rsa1.publicKey))
			expect(await provider.decrypt(enc1)).toEqual({ secret: 'alpha' })

			// 2. Subsequent use with same key succeeds
			const enc2 = await provider.encrypt({ secret: 'beta' })
			expect(verifySpy).toHaveBeenCalledTimes(2)
			expect(await provider.decrypt(enc2)).toEqual({ secret: 'beta' })

			// 3. Mismatched key without attestation is rejected
			await expect(
				provider.encrypt({ secret: 'gamma' }, { publicKey: rsa2.publicKey })
			).rejects.toThrow(/ERR_KEY_PINNING_MISMATCH/)

			verifySpy.mockRestore()
		})

		it('allows key rotation when valid reset attestation is provided via pinningOptions', async () => {
			const rsa1 = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsa2 = await CRSAEncryptionProvider.generateKeyPair(2048)
			const authority = await CKeyManager.generateSigningKeyPair('P-256')
			const store = new CMemoryKeyPinningStore()

			const provider = new CRSAEncryptionProvider({
				publicKey: rsa1.publicKey,
				privateKey: rsa1.privateKey,
				pinningStore: store,
				pinEntityId: 'peer-rsa-rot',
				pinningOptions: {
					trustedAuthorities: [authority.publicKey],
					fetchAttestation: async (entityId, oldFp, newFp) => {
						return CKeyManager.signKeyResetAttestation(
							{
								entityId,
								oldFingerprint: oldFp,
								newFingerprint: newFp,
								sequence: 1,
								expiresAt: Date.now() + 60_000
							},
							authority.privateKey,
							authority.publicKey
						)
					}
				}
			})

			await provider.encrypt({ msg: 'v1' })
			const enc2 = await provider.encrypt({ msg: 'v2' }, { publicKey: rsa2.publicKey })
			expect(await provider.decrypt(enc2, { privateKey: rsa2.privateKey })).toEqual({ msg: 'v2' })

			const updatedPin = await store.get('peer-rsa-rot')
			expect(updatedPin!.fingerprint).toBe(await CKeyManager.getKeyFingerprint(rsa2.publicKey))
			expect(updatedPin!.attestationSequence).toBe(1)
		})
	})

	describe('CECDHEncryptionProvider TOFU Key Pinning', () => {
		it('pins recipient public key on first use, accepts matching key, and rejects mismatched key', async () => {
			const ecdh1 = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdh2 = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const store = new CMemoryKeyPinningStore()
			const verifySpy = vi.spyOn(CKeyManager, 'verifyAndPinKey')

			const provider = new CECDHEncryptionProvider({
				recipientPublicKey: ecdh1.publicKey,
				recipientPrivateKey: ecdh1.privateKey,
				pinningStore: store,
				pinEntityId: 'peer-ecdh-1'
			})

			const enc1 = await provider.encrypt({ secret: 'one' })
			expect(verifySpy).toHaveBeenCalledTimes(1)
			const pin = await store.get('peer-ecdh-1')
			expect(pin).not.toBeNull()
			expect(pin!.fingerprint).toBe(await CKeyManager.getKeyFingerprint(ecdh1.publicKey))
			expect(await provider.decrypt(enc1)).toEqual({ secret: 'one' })

			await expect(
				provider.encrypt({ secret: 'two' }, { recipientPublicKey: ecdh2.publicKey })
			).rejects.toThrow(/ERR_KEY_PINNING_MISMATCH/)

			verifySpy.mockRestore()
		})
	})

	describe('Sender Signature Verification (RSA & ECDH)', () => {
		it('signs and verifies RSA value and field-level envelopes, and rejects tampered or unsigned payloads when required', async () => {
			const rsa = await CRSAEncryptionProvider.generateKeyPair(2048)
			const senderKeys = await CKeyManager.generateSigningKeyPair('P-256')
			const attackerKeys = await CKeyManager.generateSigningKeyPair('P-256')

			const sender = new CRSAEncryptionProvider({
				publicKey: rsa.publicKey,
				senderSigningPrivateKey: senderKeys.privateKey
			})
			const receiver = new CRSAEncryptionProvider({
				privateKey: rsa.privateKey,
				senderVerifyPublicKey: senderKeys.publicKey,
				requireSenderSignature: true
			})

			// Single value envelope
			const envelope = await sender.encrypt({ note: 'signed-rsa' })
			expect(typeof envelope.signature).toBe('string')
			expect(await receiver.decrypt(envelope)).toEqual({ note: 'signed-rsa' })

			// Tampered signature rejected
			await expect(
				receiver.decrypt({ ...envelope, signature: 'AAAA' })
			).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)

			// Wrong verification key rejected
			await expect(
				receiver.decrypt(envelope, { senderVerifyPublicKey: attackerKeys.publicKey })
			).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)

			// Missing signature rejected when requireSenderSignature: true
			const unsignedSender = new CRSAEncryptionProvider({ publicKey: rsa.publicKey })
			const unsignedEnvelope = await unsignedSender.encrypt({ note: 'unsigned' })
			await expect(receiver.decrypt(unsignedEnvelope)).rejects.toThrow(/ERR_SENDER_SIGNATURE_MISSING/)

			// Field-level encryption
			const rowEnc = await sender.encrypt({ id: 1, ssn: '123-45' }, { fields: ['ssn'] })
			expect(typeof rowEnc.ssn.signature).toBe('string')
			const rowDec = await receiver.decrypt(rowEnc, { fields: ['ssn'] })
			expect(rowDec).toEqual({ id: 1, ssn: '123-45' })
		})

		it('signs and verifies ECDH value and field-level envelopes, and rejects tampered or unsigned payloads when required', async () => {
			const ecdh = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const senderKeys = await CKeyManager.generateSigningKeyPair('P-256')
			const attackerKeys = await CKeyManager.generateSigningKeyPair('P-256')

			const sender = createEncryptionProvider({
				algorithm: 'ECDH',
				recipientPublicKey: ecdh.publicKey,
				senderSigningPrivateKey: senderKeys.privateKey
			})
			const receiver = createEncryptionProvider({
				algorithm: 'ECDH',
				recipientPrivateKey: ecdh.privateKey,
				senderVerifyPublicKey: senderKeys.publicKey,
				requireSenderSignature: true
			})

			// Single value envelope
			const envelope = await sender.encrypt({ note: 'signed-ecdh' })
			expect(typeof envelope.signature).toBe('string')
			expect(await receiver.decrypt(envelope)).toEqual({ note: 'signed-ecdh' })

			// Wrong verification key rejected
			await expect(
				receiver.decrypt(envelope, { senderVerifyPublicKey: attackerKeys.publicKey })
			).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)

			// Missing signature rejected when requireSenderSignature: true
			const unsignedSender = new CECDHEncryptionProvider({ recipientPublicKey: ecdh.publicKey })
			const unsignedEnvelope = await unsignedSender.encrypt({ note: 'unsigned' })
			await expect(receiver.decrypt(unsignedEnvelope)).rejects.toThrow(/ERR_SENDER_SIGNATURE_MISSING/)

			// Field-level encryption
			const rowEnc = await sender.encrypt({ id: 2, token: 'tok-abc' }, { fields: ['token'] })
			expect(typeof rowEnc.token.signature).toBe('string')
			const rowDec = await receiver.decrypt(rowEnc, { fields: ['token'] })
			expect(rowDec).toEqual({ id: 2, token: 'tok-abc' })
		})

		it('fails closed when senderPinEntityId is configured without senderVerifyPublicKey on unsigned and signed envelopes', async () => {
			const [rsa, ecdh, senderKeys] = await Promise.all([
				CRSAEncryptionProvider.generateKeyPair(2048),
				CECDHEncryptionProvider.generateKeyPair('P-256'),
				CKeyManager.generateSigningKeyPair('P-256')
			])

			const providers = [
				{
					label: 'CRSAEncryptionProvider',
					make: (opts: Record<string, unknown>) => new CRSAEncryptionProvider(opts as any),
					pub: { publicKey: rsa.publicKey },
					priv: { privateKey: rsa.privateKey }
				},
				{
					label: 'CECDHEncryptionProvider',
					make: (opts: Record<string, unknown>) => new CECDHEncryptionProvider(opts as any),
					pub: { recipientPublicKey: ecdh.publicKey },
					priv: { recipientPrivateKey: ecdh.privateKey }
				}
			]

			for (const { label, make, pub, priv } of providers) {
				const unsignedSender = make(pub)
				const signedSender = make({ ...pub, senderSigningPrivateKey: senderKeys.privateKey })
				const unsignedEnvelope = await unsignedSender.encrypt({ note: 'unsigned' })
				const signedEnvelope = await signedSender.encrypt({ note: 'signed' })

				const store = new CMemoryKeyPinningStore()

				// Negative 1: Constructor pinningStore + senderPinEntityId without senderVerifyPublicKey (and without requireSenderSignature)
				const misconfiguredReceiver = make({
					...pub,
					...priv,
					pinningStore: store,
					senderPinEntityId: 'sender-alice'
				})
				await expect(misconfiguredReceiver.decrypt(unsignedEnvelope)).rejects.toThrow(/ERR_SENDER_SIGNATURE_KEY_MISSING/)
				await expect(misconfiguredReceiver.decrypt(signedEnvelope)).rejects.toThrow(/ERR_SENDER_SIGNATURE_KEY_MISSING/)
				// Even explicit requireSenderSignature: false fails closed when senderPinEntityId is configured without a verify key
				await expect(
					misconfiguredReceiver.decrypt(unsignedEnvelope, { requireSenderSignature: false })
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_KEY_MISSING/)
				await expect(
					misconfiguredReceiver.decrypt(signedEnvelope, { requireSenderSignature: false })
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_KEY_MISSING/)

				// Negative 2: Per-call senderPinEntityId with pinningOptions.store and without senderVerifyPublicKey
				const plainReceiver = make({ ...pub, ...priv })
				await expect(
					plainReceiver.decrypt(unsignedEnvelope, {
						pinningOptions: { store },
						senderPinEntityId: 'sender-alice'
					})
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_KEY_MISSING/)
				await expect(
					plainReceiver.decrypt(signedEnvelope, {
						pinningOptions: { store },
						senderPinEntityId: 'sender-alice'
					})
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_KEY_MISSING/)

				// Negative 3: Direct helper invocation fails closed for both unsigned and signed envelopes
				await expect(
					verifyAsymmetricEnvelopeSignature(label, unsignedEnvelope, {
						pinningStore: store,
						senderPinEntityId: 'sender-alice'
					})
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_KEY_MISSING/)
				await expect(
					verifyAsymmetricEnvelopeSignature(label, signedEnvelope, {
						pinningStore: store,
						senderPinEntityId: 'sender-alice'
					})
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_KEY_MISSING/)

				// Positive 1: Existing behavior when senderPinEntityId is NOT configured (recipient-only pinEntityId + pinningStore)
				const recipientPinnedReceiver = make({
					...pub,
					...priv,
					pinningStore: store,
					pinEntityId: 'recipient-bob'
				})
				expect(await recipientPinnedReceiver.decrypt(unsignedEnvelope)).toEqual({ note: 'unsigned' })
				expect(await recipientPinnedReceiver.decrypt(signedEnvelope)).toEqual({ note: 'signed' })

				// Positive 2: When senderVerifyPublicKey IS provided alongside senderPinEntityId (constructor or per-call),
				// valid signed envelopes verify and pin cleanly while unsigned envelopes reject with ERR_SENDER_SIGNATURE_MISSING
				expect(
					await misconfiguredReceiver.decrypt(signedEnvelope, {
						senderVerifyPublicKey: senderKeys.publicKey
					})
				).toEqual({ note: 'signed' })
				expect(await store.get('sender-alice')).not.toBeNull()
				await expect(
					misconfiguredReceiver.decrypt(unsignedEnvelope, {
						senderVerifyPublicKey: senderKeys.publicKey
					})
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_MISSING/)
			}
		})
	})

	describe('Provider Context Builders', () => {
		it('forwards pinning and sender signature options in DataProvider and RequestProvider context builders', async () => {
			const store = new CMemoryKeyPinningStore()
			const senderKeys = await CKeyManager.generateSigningKeyPair('P-256')
			const pinningOptions = { clockSkewMs: 1000 }

			const encOpts = {
				enabled: true,
				pinningStore: store,
				pinEntityId: 'entity-ctx-1',
				pinningOptions,
				senderSigningPrivateKey: senderKeys.privateKey,
				senderVerifyPublicKey: senderKeys.publicKey,
				requireSenderSignature: true
			}

			const dpCtx = buildEncryptionContext(encOpts, '/api/items', 'id')
			expect(dpCtx.pinningStore).toBe(store)
			expect(dpCtx.pinEntityId).toBe('entity-ctx-1')
			expect(dpCtx.pinningOptions).toBe(pinningOptions)
			expect(dpCtx.senderSigningPrivateKey).toBe(senderKeys.privateKey)
			expect(dpCtx.senderVerifyPublicKey).toBe(senderKeys.publicKey)
			expect(dpCtx.requireSenderSignature).toBe(true)

			const reqCtx = buildRequestEncryptionContext(encOpts, '/api/items', 'POST', false)
			expect(reqCtx.pinningStore).toBe(store)
			expect(reqCtx.pinEntityId).toBe('entity-ctx-1')
			expect(reqCtx.pinningOptions).toBe(pinningOptions)
			expect(reqCtx.senderSigningPrivateKey).toBe(senderKeys.privateKey)
			expect(reqCtx.senderVerifyPublicKey).toBe(senderKeys.publicKey)
			expect(reqCtx.requireSenderSignature).toBe(true)
		})
	})
})

