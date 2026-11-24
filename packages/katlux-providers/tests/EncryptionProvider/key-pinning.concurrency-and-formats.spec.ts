import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import {
	CKeyManager,
	CMemoryKeyPinningStore,
	CIndexedDBKeyPinningStore
} from '../../services/EncryptionProvider/index'
import { KatluxIndexedDB } from '../../services/CacheProvider/KatluxIndexedDB'
import type { IKeyPin, IKeyPinChangeEvent } from '../../services/EncryptionProvider/types'

describe('Cryptographic Key Pinning Store — Concurrency, Rekeying & Authority Formats', () => {
	beforeEach(() => {
		if (typeof localStorage !== 'undefined') {
			localStorage.clear()
		}
		KatluxIndexedDB._reset()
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

