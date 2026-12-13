import { describe, it, expect, beforeAll } from 'vitest'
import type { AEncryptionProvider } from '#providers/EncryptionProvider/AEncryptionProvider'
import { CRSAEncryptionProvider } from '#providers/EncryptionProvider/CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from '#providers/EncryptionProvider/CECDHEncryptionProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { CMemoryKeyPinningStore } from '#providers/EncryptionProvider/CKeyPinningStore'
import {
	signAsymmetricEnvelope,
	verifyAsymmetricEnvelopeSignature,
	verifyPinnedRecipientKey
} from '#providers/EncryptionProvider/encryptionHelpers'
import type { IKeyPair } from '#providers/EncryptionProvider/types'

describe('TASK-144: Sender Signature Enforcement & Key Pinning Identity Hardening', () => {
	let rsaBob: IKeyPair
	let rsaCarol: IKeyPair
	let ecdhBob: IKeyPair
	let ecdhCarol: IKeyPair
	let senderSigAlice: IKeyPair
	let senderSigMallory: IKeyPair
	let authoritySig: IKeyPair

	beforeAll(async () => {
		;[rsaBob, rsaCarol, ecdhBob, ecdhCarol, senderSigAlice, senderSigMallory, authoritySig] = await Promise.all([
			CRSAEncryptionProvider.generateKeyPair(2048),
			CRSAEncryptionProvider.generateKeyPair(2048),
			CECDHEncryptionProvider.generateKeyPair('P-256'),
			CECDHEncryptionProvider.generateKeyPair('P-256'),
			CKeyManager.generateECDSAKeyPair('P-256'),
			CKeyManager.generateECDSAKeyPair('P-256'),
			CKeyManager.generateECDSAKeyPair('P-256')
		])
	})

	function createProviderPairs() {
		return [
			{
				name: 'RSA-OAEP',
				bobPair: rsaBob,
				carolPair: rsaCarol,
				makeProvider: (opts: any): AEncryptionProvider => new CRSAEncryptionProvider(opts),
				pubOpt: (pair: IKeyPair) => ({ publicKey: pair.publicKey }),
				privOpt: (pair: IKeyPair) => ({ privateKey: pair.privateKey })
			},
			{
				name: 'ECDH',
				bobPair: ecdhBob,
				carolPair: ecdhCarol,
				makeProvider: (opts: any) => new CECDHEncryptionProvider(opts),
				pubOpt: (pair: IKeyPair) => ({ recipientPublicKey: pair.publicKey }),
				privOpt: (pair: IKeyPair) => ({ recipientPrivateKey: pair.privateKey })
			}
		]
	}

	describe('AC [0] & [3]: Mandatory sender signature enforcement when senderVerifyPublicKey is configured', () => {
		it('automatically rejects unsigned and stripped-signature envelopes when senderVerifyPublicKey is configured without requireSenderSignature', async () => {
			for (const { bobPair, makeProvider, pubOpt, privOpt } of createProviderPairs()) {
				const sender = makeProvider({
					...pubOpt(bobPair),
					senderSigningPrivateKey: senderSigAlice.privateKey
				})
				const unsignedSender = makeProvider(pubOpt(bobPair))

				// Receiver configures ONLY senderVerifyPublicKey (no requireSenderSignature: true, non-strict)
				const receiver = makeProvider({
					...pubOpt(bobPair),
					...privOpt(bobPair),
					senderVerifyPublicKey: senderSigAlice.publicKey
				})

				// Positive: properly signed envelope verifies and decrypts cleanly
				const signed = await sender.encrypt({ msg: 'authentic' })
				expect(typeof signed.signature).toBe('string')
				expect(await receiver.decrypt(signed)).toEqual({ msg: 'authentic' })

				// Negative 1: completely unsigned envelope is rejected by default
				const unsigned = await unsignedSender.encrypt({ msg: 'forged-unsigned' })
				await expect(receiver.decrypt(unsigned)).rejects.toThrow(/ERR_SENDER_SIGNATURE_MISSING/)

				// Negative 2: stripped signature is rejected by default
				const stripped = { ...signed }
				delete stripped.signature
				await expect(receiver.decrypt(stripped)).rejects.toThrow(/ERR_SENDER_SIGNATURE_MISSING/)

				// Negative 3: empty / whitespace signature is rejected by default
				await expect(receiver.decrypt({ ...signed, signature: '' })).rejects.toThrow(/ERR_SENDER_SIGNATURE_MISSING/)
				await expect(receiver.decrypt({ ...signed, signature: '   ' })).rejects.toThrow(/ERR_SENDER_SIGNATURE_MISSING/)

				// Negative 4: per-call senderVerifyPublicKey also fails closed without requireSenderSignature
				const plainReceiver = makeProvider({ ...pubOpt(bobPair), ...privOpt(bobPair) })
				await expect(
					plainReceiver.decrypt(unsigned, { senderVerifyPublicKey: senderSigAlice.publicKey })
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_MISSING/)

				// Negative 5: under strict: true, requireSenderSignature: false CANNOT bypass verification when key is set
				await expect(
					receiver.decrypt(unsigned, { strict: true, requireSenderSignature: false })
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_MISSING/)

				// Escape hatch: explicit requireSenderSignature: false in non-strict mode allows unsigned,
				// but still rejects tampered signatures if a signature is present
				expect(
					await receiver.decrypt(unsigned, { requireSenderSignature: false })
				).toEqual({ msg: 'forged-unsigned' })
				await expect(
					receiver.decrypt(
						{ ...signed, signature: Buffer.from('bad-sig').toString('base64') },
						{ requireSenderSignature: false }
					)
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)

				// Negative 6: requireSenderSignature: true without senderVerifyPublicKey rejects both unsigned and signed
				await expect(
					plainReceiver.decrypt(unsigned, { requireSenderSignature: true })
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_MISSING/)
				await expect(
					plainReceiver.decrypt(signed, { requireSenderSignature: true })
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_KEY_MISSING/)
			}
		})
	})

	describe('AC [1]: Signed payload covers AAD value, recipient, and freshness', () => {
		it('binds exact AAD value (explicit, field-level, and request-context) into the sender signature', async () => {
			for (const { bobPair, makeProvider, pubOpt, privOpt } of createProviderPairs()) {
				const sender = makeProvider({
					...pubOpt(bobPair),
					senderSigningPrivateKey: senderSigAlice.privateKey
				})
				const receiver = makeProvider({
					...pubOpt(bobPair),
					...privOpt(bobPair),
					senderVerifyPublicKey: senderSigAlice.publicKey
				})

				// 1. Explicit AAD value binding
				const signedWithAad = await sender.encryptValue('secret-aad', { aad: 'tenant:alpha' })
				expect(await receiver.decryptValue(signedWithAad, { aad: 'tenant:alpha' })).toBe('secret-aad')
				// Mismatched AAD fails signature verification BEFORE decryption
				await expect(
					receiver.decryptValue(signedWithAad, { aad: 'tenant:beta' })
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)
				// Missing AAD fails signature verification
				await expect(
					receiver.decryptValue(signedWithAad)
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)

				// 2. Field-level record/field AAD binding prevents cross-record & cross-field replay
				const signedRec = await sender.encrypt({ id: 10, secret: 'field-secret' }, { fields: ['secret'] })
				expect((await receiver.decrypt(signedRec, { fields: ['secret'] })).secret).toBe('field-secret')
				await expect(
					receiver.decrypt({ id: 99, secret: signedRec.secret }, { fields: ['secret'] })
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)
				await expect(
					receiver.decrypt({ id: 10, other: signedRec.secret }, { fields: ['other'] })
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)

				// 3. Request-context AAD binding
				const signedReq = await sender.encryptValue('req-secret', {
					bindRequestContextAad: true,
					method: 'GET',
					url: '/api/items?t=1'
				})
				expect(
					await receiver.decryptValue(signedReq, {
						bindRequestContextAad: true,
						method: 'GET',
						url: '/api/items?t=1'
					})
				).toBe('req-secret')
				await expect(
					receiver.decryptValue(signedReq, {
						bindRequestContextAad: true,
						method: 'GET',
						url: '/api/items?t=2'
					})
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)
			}
		})

		it('binds recipient identity (public-key fingerprint or explicit recipientId) into the signature and rejects misdirected/tampered envelopes', async () => {
			for (const { bobPair, carolPair, makeProvider, pubOpt, privOpt } of createProviderPairs()) {
				const bobFp = await CKeyManager.getKeyFingerprint(bobPair.publicKey)
				const carolFp = await CKeyManager.getKeyFingerprint(carolPair.publicKey)

				const senderToBob = makeProvider({
					...pubOpt(bobPair),
					senderSigningPrivateKey: senderSigAlice.privateKey
				})
				const bobReceiver = makeProvider({
					...pubOpt(bobPair),
					...privOpt(bobPair),
					senderVerifyPublicKey: senderSigAlice.publicKey
				})
				const carolReceiver = makeProvider({
					...pubOpt(carolPair),
					...privOpt(carolPair),
					senderVerifyPublicKey: senderSigAlice.publicKey
				})

				const signedForBob = await senderToBob.encryptValue('for-bob-only')
				expect(signedForBob.recipient).toBe(bobFp)
				expect(await bobReceiver.decryptValue(signedForBob)).toBe('for-bob-only')

				// Forwarding Bob's signed envelope to Carol fails recipient check
				await expect(carolReceiver.decryptValue(signedForBob)).rejects.toThrow(/ERR_SENDER_SIGNATURE_RECIPIENT_MISMATCH/)

				// Stripping recipient fails
				const strippedRecipient = { ...signedForBob }
				delete strippedRecipient.recipient
				await expect(bobReceiver.decryptValue(strippedRecipient)).rejects.toThrow(/ERR_SENDER_SIGNATURE_RECIPIENT_MISSING/)

				// Rewriting recipient to Carol's fingerprint breaks the ECDSA signature
				await expect(
					carolReceiver.decryptValue({ ...signedForBob, recipient: carolFp })
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)

				// Explicit recipientId binding (positive match & negative mismatch)
				const signedWithId = await senderToBob.encryptValue('custom-recipient', { recipientId: 'org:bob-vault' })
				expect(signedWithId.recipient).toBe('org:bob-vault')
				expect(
					await bobReceiver.decryptValue(signedWithId, { recipientId: 'org:bob-vault' })
				).toBe('custom-recipient')
				await expect(
					bobReceiver.decryptValue(signedWithId, { recipientId: 'org:carol-vault' })
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_RECIPIENT_MISMATCH/)
				// Receiver omitting recipientId falls back to Bob's key fingerprint != 'org:bob-vault' -> fails closed
				await expect(
					bobReceiver.decryptValue(signedWithId)
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_RECIPIENT_MISMATCH/)

				// Private-key-only receiver (non-extractable privateKey, no publicKey) still verifies signed recipient
				const privOnlyBob = makeProvider({
					...privOpt(bobPair),
					senderVerifyPublicKey: senderSigAlice.publicKey
				})
				expect(await privOnlyBob.decryptValue(signedForBob)).toBe('for-bob-only')
				await expect(
					privOnlyBob.decryptValue({ ...signedForBob, recipient: carolFp })
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)
				await expect(
					privOnlyBob.decryptValue(strippedRecipient)
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_RECIPIENT_MISSING/)
			}
		})

		it('binds freshness (signedAt, sigNonce, optional signatureExpiresAt) into the signature and rejects stale, expired, future, or tampered freshness metadata', async () => {
			const baseNow = 1_750_000_000_000

			for (const { bobPair, makeProvider, pubOpt, privOpt } of createProviderPairs()) {
				const sender = makeProvider({
					...pubOpt(bobPair),
					senderSigningPrivateKey: senderSigAlice.privateKey
				})
				const receiver = makeProvider({
					...pubOpt(bobPair),
					...privOpt(bobPair),
					senderVerifyPublicKey: senderSigAlice.publicKey
				})

				const env1 = await sender.encryptValue('fresh-msg', {
					signatureNow: baseNow,
					signatureTtlMs: 60_000
				})
				const env2 = await sender.encryptValue('fresh-msg', {
					signatureNow: baseNow,
					signatureTtlMs: 60_000
				})

				expect(env1.signedAt).toBe(baseNow)
				expect(env1.signatureExpiresAt).toBe(baseNow + 60_000)
				expect(typeof env1.sigNonce).toBe('string')
				expect(env1.sigNonce!.length).toBeGreaterThan(0)
				// Per-envelope freshness nonce is unique
				expect(env1.sigNonce).not.toBe(env2.sigNonce)

				// Positive: valid within TTL & maxSignatureAgeMs
				expect(
					await receiver.decryptValue(env1, {
						signatureNow: baseNow + 30_000,
						maxSignatureAgeMs: 60_000,
						signatureClockSkewMs: 5_000
					})
				).toBe('fresh-msg')

				// Negative 1: expired past signatureExpiresAt + clockSkewMs
				await expect(
					receiver.decryptValue(env1, {
						signatureNow: baseNow + 66_000,
						signatureClockSkewMs: 5_000
					})
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_EXPIRED/)

				// Negative 2: exceeds maxSignatureAgeMs + clockSkewMs (even without signatureExpiresAt)
				const noTtlEnv = await sender.encryptValue('age-checked', { signatureNow: baseNow })
				expect(noTtlEnv.signatureExpiresAt).toBeUndefined()
				await expect(
					receiver.decryptValue(noTtlEnv, {
						signatureNow: baseNow + 120_000,
						maxSignatureAgeMs: 30_000,
						signatureClockSkewMs: 5_000
					})
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_EXPIRED/)

				// Negative 3: future-dated signedAt beyond clockSkewMs
				await expect(
					receiver.decryptValue(env1, {
						signatureNow: baseNow - 10_000,
						signatureClockSkewMs: 5_000
					})
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_FRESHNESS_INVALID/)

				// Negative 4: tampered signedAt / signatureExpiresAt / sigNonce breaks ECDSA signature
				await expect(
					receiver.decryptValue(
						{ ...env1, signedAt: baseNow + 1_000 },
						{ signatureNow: baseNow + 1_000 }
					)
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)
				await expect(
					receiver.decryptValue(
						{ ...env1, signatureExpiresAt: baseNow + 999_999 },
						{ signatureNow: baseNow + 10_000 }
					)
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)
				await expect(
					receiver.decryptValue(
						{ ...env1, sigNonce: Buffer.from('0123456789abcdef').toString('base64') },
						{ signatureNow: baseNow + 10_000 }
					)
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)

				// Negative 5: stripped signedAt or sigNonce rejected
				const noSignedAt = { ...env1 }
				delete noSignedAt.signedAt
				await expect(receiver.decryptValue(noSignedAt, { signatureNow: baseNow })).rejects.toThrow(/ERR_SENDER_SIGNATURE_FRESHNESS_INVALID/)

				const noNonce = { ...env1 }
				delete noNonce.sigNonce
				await expect(receiver.decryptValue(noNonce, { signatureNow: baseNow })).rejects.toThrow(/ERR_SENDER_SIGNATURE_FRESHNESS_INVALID/)
			}
		})

		it('rejects direct signAsymmetricEnvelope without recipient identity and validates invalid freshness config', async () => {
			const dummyEnv = {
				__encrypted: true as const,
				ciphertext: 'abc',
				iv: 'def',
				alg: 'RSA-OAEP-2048+AES-GCM-256' as const
			}
			await expect(
				signAsymmetricEnvelope(dummyEnv, { senderSigningPrivateKey: senderSigAlice.privateKey })
			).rejects.toThrow(/ERR_SENDER_SIGNATURE_RECIPIENT_MISSING/)

			await expect(
				signAsymmetricEnvelope(
					dummyEnv,
					{ senderSigningPrivateKey: senderSigAlice.privateKey, signatureTtlMs: -10 },
					undefined,
					{ recipient: 'peer-bob' }
				)
			).rejects.toThrow(/ERR_SENDER_SIGNATURE_CONFIG_INVALID/)

			const signed = await signAsymmetricEnvelope(
				dummyEnv,
				{ senderSigningPrivateKey: senderSigAlice.privateKey, aad: 'direct-aad', signatureNow: 1_750_000_000_000 },
				undefined,
				{ recipient: 'peer-bob' }
			)
			await expect(
				verifyAsymmetricEnvelopeSignature(
					'TestProvider',
					signed,
					{ senderVerifyPublicKey: senderSigAlice.publicKey, aad: 'direct-aad', maxSignatureAgeMs: 0, signatureNow: 1_750_000_000_000 },
					undefined,
					{ recipient: 'peer-bob' }
				)
			).rejects.toThrow(/ERR_SENDER_SIGNATURE_CONFIG_INVALID/)
		})
	})

	describe('AC [2] & [3]: Explicit pinEntityId requirement, sender key pinning on decrypt, and fail-closed without store', () => {
		it('throws ERR_KEY_PINNING_STORE_MISSING when key-pinning options are supplied without a backing store', async () => {
			for (const { bobPair, makeProvider, pubOpt, privOpt } of createProviderPairs()) {
				// 1. pinEntityId without pinningStore on encrypt (constructor)
				const p1 = makeProvider({ ...pubOpt(bobPair), pinEntityId: 'peer-bob' })
				await expect(p1.encryptValue('secret')).rejects.toThrow(/ERR_KEY_PINNING_STORE_MISSING/)

				// 2. pinEntityId without pinningStore on encrypt (per-call)
				const p2 = makeProvider(pubOpt(bobPair))
				await expect(p2.encryptValue('secret', { pinEntityId: 'peer-bob' })).rejects.toThrow(/ERR_KEY_PINNING_STORE_MISSING/)

				// 3. pinningOptions without store on encrypt
				const p3 = makeProvider({
					...pubOpt(bobPair),
					pinningOptions: { trustedAuthorities: [authoritySig.publicKey] }
				})
				await expect(p3.encryptValue('secret')).rejects.toThrow(/ERR_KEY_PINNING_STORE_MISSING/)

				// 4. Empty pinningOptions object without store still fails closed
				await expect(p2.encryptValue('secret', { pinningOptions: {} })).rejects.toThrow(/ERR_KEY_PINNING_STORE_MISSING/)

				// 5. senderPinEntityId / pinEntityId / pinningOptions without store on decrypt fails closed
				const signed = await makeProvider({
					...pubOpt(bobPair),
					senderSigningPrivateKey: senderSigAlice.privateKey
				}).encryptValue('signed-payload')
				const decProv = makeProvider({
					...pubOpt(bobPair),
					...privOpt(bobPair),
					senderVerifyPublicKey: senderSigAlice.publicKey
				})
				await expect(decProv.decryptValue(signed, { pinEntityId: 'sender-alice' })).rejects.toThrow(/ERR_KEY_PINNING_STORE_MISSING/)
				await expect(decProv.decryptValue(signed, { senderPinEntityId: 'sender-alice' })).rejects.toThrow(/ERR_KEY_PINNING_STORE_MISSING/)
				await expect(decProv.decryptValue(signed, { pinningOptions: { clockSkewMs: 1000 } })).rejects.toThrow(/ERR_KEY_PINNING_STORE_MISSING/)
			}

			// Direct helper check
			await expect(
				verifyPinnedRecipientKey(rsaBob.publicKey, 'kid-1', { pinEntityId: 'peer-bob' })
			).rejects.toThrow(/ERR_KEY_PINNING_STORE_MISSING/)
		})

		it('requires explicit non-empty pinEntityId when pinningStore is configured and never defaults to kid or "default"', async () => {
			for (const { bobPair, carolPair, makeProvider, pubOpt } of createProviderPairs()) {
				const store = new CMemoryKeyPinningStore()

				// Missing pinEntityId even when kid is provided MUST reject (no kid || 'default' TOFU bypass)
				const noEntityProvider = makeProvider({
					...pubOpt(bobPair),
					kid: 'attacker-chosen-kid',
					pinningStore: store
				})
				await expect(noEntityProvider.encryptValue('secret')).rejects.toThrow(/ERR_KEY_PINNING_ENTITY_ID_MISSING/)
				expect(await store.get('attacker-chosen-kid')).toBeNull()
				expect(await store.get('default')).toBeNull()

				// Whitespace-only pinEntityId also rejects
				await expect(
					noEntityProvider.encryptValue('secret', { pinEntityId: '   ' })
				).rejects.toThrow(/ERR_KEY_PINNING_ENTITY_ID_MISSING/)

				// Positive: explicit pinEntityId pins recipient key, and changing kid does NOT grant a fresh TOFU pin
				const pinnedProvider = makeProvider({
					...pubOpt(bobPair),
					pinningStore: store,
					pinEntityId: 'peer-bob-stable'
				})
				const first = await pinnedProvider.encryptValue('msg-1', { kid: 'kid-v1' })
				expect(first.kid).toBe('kid-v1')
				expect(await store.get('peer-bob-stable')).toBeTruthy()

				// Rotating kid while keeping same key succeeds
				const second = await pinnedProvider.encryptValue('msg-2', { kid: 'kid-v2' })
				expect(second.kid).toBe('kid-v2')

				// Substituting a rogue public key under a brand-new kid STILL fails pinning against 'peer-bob-stable'
				await expect(
					pinnedProvider.encryptValue('rogue-msg', {
						...pubOpt(carolPair),
						kid: 'rogue-kid-v999'
					})
				).rejects.toThrow(/ERR_KEY_PINNING_MISMATCH/)
			}
		})

		it('enforces key pinning for senderVerifyPublicKey on the decryption path and supports attested key rotation', async () => {
			for (const { bobPair, makeProvider, pubOpt, privOpt } of createProviderPairs()) {
				const store = new CMemoryKeyPinningStore()

				const aliceSender = makeProvider({
					...pubOpt(bobPair),
					senderSigningPrivateKey: senderSigAlice.privateKey
				})
				const mallorySender = makeProvider({
					...pubOpt(bobPair),
					senderSigningPrivateKey: senderSigMallory.privateKey
				})

				const envFromAlice = await aliceSender.encryptValue('hello-from-alice')
				const envFromMallory = await mallorySender.encryptValue('hello-from-mallory')

				// Decryptor with pinningStore but missing pinEntityId / senderPinEntityId rejects
				const missingEntityDecryptor = makeProvider({
					...pubOpt(bobPair),
					...privOpt(bobPair),
					senderVerifyPublicKey: senderSigAlice.publicKey,
					pinningStore: store
				})
				await expect(missingEntityDecryptor.decryptValue(envFromAlice)).rejects.toThrow(/ERR_KEY_PINNING_ENTITY_ID_MISSING/)

				// Dual-key provider: recipient key pinned under pinEntityId, sender verify key pinned under senderPinEntityId
				const bobProvider = makeProvider({
					...pubOpt(bobPair),
					...privOpt(bobPair),
					pinningStore: store,
					pinEntityId: 'recipient-bob',
					senderPinEntityId: 'sender-alice',
					senderVerifyPublicKey: senderSigAlice.publicKey
				})

				// Encrypt pins recipient-bob; decrypt pins sender-alice (no collision in shared store)
				await bobProvider.encryptValue('outbound')
				expect(await bobProvider.decryptValue(envFromAlice)).toBe('hello-from-alice')
				expect(await store.get('recipient-bob')).toBeTruthy()
				expect(await store.get('sender-alice')).toBeTruthy()
				expect((await store.get('recipient-bob'))!.fingerprint).not.toBe((await store.get('sender-alice'))!.fingerprint)

				// Swapping senderVerifyPublicKey to Mallory's key for the same sender entity rejects with pin mismatch
				await expect(
					bobProvider.decryptValue(envFromMallory, {
						senderVerifyPublicKey: senderSigMallory.publicKey
					})
				).rejects.toThrow(/ERR_KEY_PINNING_MISMATCH/)

				// Positive: legitimate attested key rotation for sender-alice succeeds
				const oldFp = await CKeyManager.getKeyFingerprint(senderSigAlice.publicKey)
				const newFp = await CKeyManager.getKeyFingerprint(senderSigMallory.publicKey)
				const attestation = await CKeyManager.signKeyResetAttestation(
					{
						entityId: 'sender-alice',
						oldFingerprint: oldFp,
						newFingerprint: newFp,
						sequence: 1,
						expiresAt: Date.now() + 60_000
					},
					authoritySig.privateKey,
					authoritySig.publicKey
				)
				expect(
					await bobProvider.decryptValue(envFromMallory, {
						senderVerifyPublicKey: senderSigMallory.publicKey,
						pinningOptions: {
							trustedAuthorities: [authoritySig.publicKey],
							fetchAttestation: async () => attestation
						}
					})
				).toBe('hello-from-mallory')
				expect((await store.get('sender-alice'))!.fingerprint).toBe(newFp)
			}
		})
	})
})

