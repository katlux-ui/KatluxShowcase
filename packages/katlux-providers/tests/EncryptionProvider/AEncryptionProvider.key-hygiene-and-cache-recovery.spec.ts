import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as crypto from 'node:crypto'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CRSAEncryptionProvider } from '#providers/EncryptionProvider/CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from '#providers/EncryptionProvider/CECDHEncryptionProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { CSearchIndex } from '#providers/EncryptionProvider/CSearchIndex'
import { getSubtleCrypto } from '#providers/EncryptionProvider/cryptoUtils'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { ACacheProvider } from '#providers/CacheProvider/ACacheProvider'
import { CMemoryCache } from '#providers/CacheProvider/CMemoryCache'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'

class TestMapCache extends ACacheProvider {
	store = new Map<string, any>()
	removeCalls: string[] = []
	throwOnRemove = false

	getKeyList(): string[] {
		return Array.from(this.store.keys())
	}

	async get<T>(key: string): Promise<T | null> {
		return this.store.has(key) ? (this.store.get(key) as T) : null
	}

	async set<T>(key: string, data: T): Promise<void> {
		this.store.set(key, data)
	}

	async remove(key: string): Promise<void> {
		this.removeCalls.push(key)
		if (this.throwOnRemove) {
			throw new Error('Simulated cache remove failure')
		}
		this.store.delete(key)
	}

	async removeByPrefix(prefix: string): Promise<void> {
		for (const k of Array.from(this.store.keys())) {
			if (k.startsWith(prefix)) this.store.delete(k)
		}
	}

	async getRemainingTime(key: string): Promise<number | null> {
		return this.store.has(key) ? 60_000 : null
	}

	async cleanupExpired(): Promise<void> {}
}

describe('AEncryptionProvider', () => {
	describe('TASK-147-02: Logout key cleanup in clearKeys() and dispose()', () => {
		beforeEach(() => {
			CKeyManager.clearBlindIndexKeyCache()
		})

		afterEach(() => {
			CKeyManager.clearBlindIndexKeyCache()
		})

		it('clears _hmacKey and CKeyManager blind-index cache on clearKeys() and dispose()', async () => {
			const provider = new CWebCryptoEncryptionProvider('data-key-secret-2026', {
				hmacKey: 'bidx-passphrase-secret-2026'
			})

			// Positive path: blind index works before logout and populates CKeyManager cache
			const tokenBefore = await provider.computeBlindIndex('alice@example.com', { field: 'email' })
			expect(tokenBefore).toMatch(/^[a-f0-9]{64}$/)
			expect(provider.getHmacKey()).toBe('bidx-passphrase-secret-2026')
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBeGreaterThan(0)

			// Logout via clearKeys()
			provider.clearKeys()
			expect(provider.getDefaultKey()).toBeUndefined()
			expect(provider.getHmacKey()).toBeUndefined()
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBe(0)
			await expect(provider.computeBlindIndex('alice@example.com', { field: 'email' }))
				.rejects.toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)

			// Re-configure and test dispose()
			provider.setDefaultKey('data-key-secret-2026-v2')
			provider.setHmacKey('bidx-passphrase-secret-2026-v2')
			const tokenV2 = await provider.computeBlindIndex('bob@example.com', { field: 'email' })
			expect(tokenV2).toMatch(/^[a-f0-9]{64}$/)
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBeGreaterThan(0)

			provider.dispose()
			expect(provider.getDefaultKey()).toBeUndefined()
			expect(provider.getHmacKey()).toBeUndefined()
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBe(0)
			await expect(provider.computeBlindIndex('bob@example.com', { field: 'email' }))
				.rejects.toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)
		})

		it('purges stale blind-index cache entries when rotating hmacKey via setHmacKey() or CKeyManager.clearKeys()', async () => {
			const provider = new CWebCryptoEncryptionProvider('data-key-rotate-2026', {
				hmacKey: 'bidx-key-phase-1'
			})
			await provider.computeBlindIndex('secret@example.com', { field: 'email' })
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBe(1)

			// Rotating hmacKey clears prior cached derived key
			provider.setHmacKey('bidx-key-phase-2')
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBe(0)

			await provider.computeBlindIndex('secret@example.com', { field: 'email' })
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBe(1)

			CKeyManager.clearKeys()
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBe(0)
		})

		it('clears asymmetric senderSigningPrivateKey and senderVerifyPublicKey on clearKeys() and dispose()', async () => {
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const signingPair = await CKeyManager.generateSigningKeyPair('P-256')

			const rsa = new CRSAEncryptionProvider({
				publicKey: rsaPair.publicKey,
				privateKey: rsaPair.privateKey,
				senderSigningPrivateKey: signingPair.privateKey,
				senderVerifyPublicKey: signingPair.publicKey,
				hmacKey: 'rsa-bidx-secret'
			})

			// Positive path: signs and verifies before logout
			const signedRsa = await rsa.encrypt({ msg: 'signed-rsa' })
			expect(signedRsa.signature).toBeDefined()
			expect(await rsa.decrypt(signedRsa)).toEqual({ msg: 'signed-rsa' })
			await rsa.computeBlindIndex('rsa-term', { field: 'email' })
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBeGreaterThan(0)

			// Clear keys on RSA provider
			rsa.clearKeys()
			expect((rsa as any).senderSigningPrivateKey).toBeUndefined()
			expect((rsa as any).senderVerifyPublicKey).toBeUndefined()
			expect(rsa.getHmacKey()).toBeUndefined()
			expect(rsa.getPublicKey()).toBeUndefined()
			expect(rsa.getPrivateKey()).toBeUndefined()
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBe(0)

			// Re-attaching recipient keys after logout must NOT sign with the old senderSigningPrivateKey
			rsa.setPublicKey(rsaPair.publicKey)
			rsa.setPrivateKey(rsaPair.privateKey)
			const unsignedAfterClear = await rsa.encrypt({ msg: 'post-logout' })
			expect(unsignedAfterClear.signature).toBeUndefined()

			// ECDH provider dispose()
			const ecdh = new CECDHEncryptionProvider({
				recipientPublicKey: ecdhPair.publicKey,
				recipientPrivateKey: ecdhPair.privateKey,
				senderSigningPrivateKey: signingPair.privateKey,
				senderVerifyPublicKey: signingPair.publicKey,
				hmacKey: 'ecdh-bidx-secret'
			})
			const signedEcdh = await ecdh.encrypt({ msg: 'signed-ecdh' })
			expect(signedEcdh.signature).toBeDefined()
			expect(await ecdh.decrypt(signedEcdh)).toEqual({ msg: 'signed-ecdh' })

			ecdh.dispose()
			expect((ecdh as any).senderSigningPrivateKey).toBeUndefined()
			expect((ecdh as any).senderVerifyPublicKey).toBeUndefined()
			expect(ecdh.getHmacKey()).toBeUndefined()
			expect(ecdh.getRecipientPublicKey()).toBeUndefined()
			expect(ecdh.getRecipientPrivateKey()).toBeUndefined()
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBe(0)
		})

		it('clears CSearchIndex HMAC keys on dispose() and CFlatClientDataProvider.clearEncryption()', async () => {
			const searchIndex = new CSearchIndex('search-index-hmac-secret', ['email'], { kdfIterations: 1000 })
			const tok = await searchIndex.computeToken('alice@example.com', 'email')
			expect(tok).toMatch(/^[a-f0-9]{64}$/)
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBeGreaterThan(0)

			searchIndex.dispose()
			expect((searchIndex as any)._hmacKey).toBeUndefined()
			expect((searchIndex as any)._rawKeyMaterial).toBeUndefined()
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBe(0)
			await expect(searchIndex.computeToken('alice@example.com', 'email'))
				.rejects.toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)

			// Also verify via AEncryptedClientProvider.clearEncryption()
			const dataProvider = new CFlatClientDataProvider({
				encryption: {
					enabled: true,
					key: 'flat-data-key-secret',
					hmacKey: 'flat-bidx-key-secret',
					fields: ['email'],
					blindIndexFields: ['email'],
					searchIndex: true,
					kdfIterations: 1000
				}
			})
			await dataProvider.setData([{ id: 1, email: 'carol@example.com' }])
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBeGreaterThan(0)
			const capturedIndex = dataProvider.searchIndex
			expect(capturedIndex).toBeDefined()

			dataProvider.clearEncryption()
			expect(dataProvider.searchIndex).toBeUndefined()
			expect((capturedIndex as any)._hmacKey).toBeUndefined()
			expect((CKeyManager as any)._bidxHmacKeyCache.size).toBe(0)
		})

		it('zeroizes intermediate masterBits buffer even if HKDF derivation throws in deriveBlindIndexHmacKey', async () => {
			const subtle = getSubtleCrypto()
			const origDeriveBits = subtle.deriveBits.bind(subtle)
			const origImportKey = subtle.importKey.bind(subtle)
			let capturedMasterBits: Uint8Array | undefined

			const deriveBitsSpy = vi.spyOn(subtle, 'deriveBits').mockImplementation(async (...args: any[]) => {
				const buf = await (origDeriveBits as any)(...args)
				capturedMasterBits = new Uint8Array(buf)
				return buf
			})
			const importKeySpy = vi.spyOn(subtle, 'importKey').mockImplementation(async (format: any, keyData: any, alg: any, extractable: any, usages: any) => {
				if (alg === 'HKDF') {
					throw new Error('Simulated HKDF failure')
				}
				return await (origImportKey as any)(format, keyData, alg, extractable, usages)
			})

			try {
				await expect(
					CKeyManager.deriveBlindIndexHmacKey('zeroize-test-passphrase', { kdfIterations: 1000 })
				).rejects.toThrow('Simulated HKDF failure')

				expect(capturedMasterBits).toBeDefined()
				expect(capturedMasterBits!.every(b => b === 0)).toBe(true)
			} finally {
				deriveBitsSpy.mockRestore()
				importKeySpy.mockRestore()
			}
		})
	})

	describe('TASK-147-02: Cache decryption failure eviction & recovery in RequestProvider', () => {
		const originalFetch = (globalThis as any).$fetch

		beforeEach(() => {
			RequestProvider.resetEphemeralKeyDiscriminators()
			CMemoryCache.getInstance().removeByPrefix('')
		})

		afterEach(() => {
			;(globalThis as any).$fetch = originalFetch
			RequestProvider.resetEphemeralKeyDiscriminators()
		})

		it('evicts undecryptable cached entry after same-kid key rotation and recovers cleanly from network', async () => {
			const cache = new TestMapCache()
			const mockFetch = vi.fn()
				.mockResolvedValueOnce({ user: 'alice', version: 1 })
				.mockResolvedValueOnce({ user: 'alice', version: 2 })
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider(cache, 60_000)

			// 1. Fetch and cache encrypted payload under kid 'session-k1' with Key A
			rp.setEncryption({
				enabled: true,
				key: 'session-secret-key-A-before-rotation',
				kid: 'session-k1',
				kdfIterations: 1000
			})
			const first = await rp.request<any>('/api/profile')
			expect(first).toEqual({ user: 'alice', version: 1 })
			expect(mockFetch).toHaveBeenCalledTimes(1)

			// Positive check: second request with same key hits cache without fetching
			const cachedHit = await rp.request<any>('/api/profile')
			expect(cachedHit).toEqual({ user: 'alice', version: 1 })
			expect(mockFetch).toHaveBeenCalledTimes(1)

			// 2. Rotate underlying key material while keeping the same kid 'session-k1'
			// (causes uniqueKey collision with the old unreadable encrypted cache entry)
			rp.setEncryption({
				enabled: true,
				key: 'session-secret-key-B-after-rotation',
				kid: 'session-k1',
				kdfIterations: 1000
			})

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			try {
				const recovered = await rp.request<any>('/api/profile')
				expect(recovered).toEqual({ user: 'alice', version: 2 })
				expect(mockFetch).toHaveBeenCalledTimes(2)
				expect(cache.removeCalls.length).toBe(1)
				expect(warnSpy).toHaveBeenCalledWith(
					expect.stringContaining('evicting stale cache entry and re-fetching'),
					expect.anything()
				)
			} finally {
				warnSpy.mockRestore()
			}

			// 3. Subsequent request hits the newly re-encrypted cache entry cleanly
			const refreshedHit = await rp.request<any>('/api/profile')
			expect(refreshedHit).toEqual({ user: 'alice', version: 2 })
			expect(mockFetch).toHaveBeenCalledTimes(2)
		})

		it('evicts tampered/corrupted cached envelope and still recovers even if provider.remove() throws', async () => {
			const cache = new TestMapCache()
			const mockFetch = vi.fn()
				.mockResolvedValueOnce({ secret: 'initial' })
				.mockResolvedValueOnce({ secret: 'fresh-after-corruption' })
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider(cache, 60_000)
			rp.setEncryption({
				enabled: true,
				key: 'corrupt-cache-recovery-key',
				kid: 'corrupt-kid',
				kdfIterations: 1000
			})

			await rp.request('/api/doc')
			expect(cache.store.size).toBe(1)

			// Tamper with stored ciphertext in cache
			const [storedKey, storedEnvelope] = Array.from(cache.store.entries())[0]
			cache.store.set(storedKey, { ...storedEnvelope, ciphertext: 'AAAA_corrupted_ciphertext_AAAA==' })
			cache.throwOnRemove = true

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			try {
				const recovered = await rp.request<any>('/api/doc')
				expect(recovered).toEqual({ secret: 'fresh-after-corruption' })
				expect(mockFetch).toHaveBeenCalledTimes(2)
				expect(cache.removeCalls).toContain(storedKey)
			} finally {
				warnSpy.mockRestore()
			}
		})

		it('preserves strict fail-closed behavior when server also returns invalid plaintext after cache eviction', async () => {
			const cache = new TestMapCache()
			const mockFetch = vi.fn().mockResolvedValue({ leaked: 'unencrypted-server-response' })
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider(cache, 60_000)
			rp.setEncryption({
				enabled: true,
				key: 'strict-cache-key',
				kid: 'strict-kid',
				strict: true,
				kdfIterations: 1000
			})

			const uniqueKey = rp.getUniqueKey('/api/strict-doc')
			await cache.set(uniqueKey, {
				__encrypted: true,
				alg: 'AES-GCM',
				ciphertext: 'AAAA_unreadable_AAAA==',
				iv: 'MDEyMzQ1Njc4OWFi'
			})

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			try {
				await expect(rp.request('/api/strict-doc')).rejects.toThrow(/Strict decryption violation/)
				expect(cache.removeCalls).toContain(uniqueKey)
				expect(mockFetch).toHaveBeenCalledTimes(1)
			} finally {
				warnSpy.mockRestore()
			}
		})

		it('catches and evicts undecryptable entry during secondary fallback cache read when response is null', async () => {
			const cache = new TestMapCache()
			const mockFetch = vi.fn().mockResolvedValue(null)
			;(globalThis as any).$fetch = mockFetch

			const rp = new RequestProvider(cache, 60_000)
			rp.setEncryption({
				enabled: true,
				key: 'fallback-cache-key',
				kid: 'fallback-kid',
				kdfIterations: 1000
			})

			const uniqueKey = rp.getUniqueKey('/api/empty-doc')
			// Simulate cache returning an undecryptable payload on both primary and fallback reads
			const badEntry = {
				__encrypted: true,
				alg: 'AES-GCM',
				ciphertext: 'AAAA_bad_fallback_AAAA==',
				iv: 'MDEyMzQ1Njc4OWFi'
			}
			const getSpy = vi.spyOn(cache, 'get')
				.mockResolvedValueOnce(null)
				.mockResolvedValueOnce(badEntry)

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			try {
				const res = await rp.request('/api/empty-doc')
				expect(res).toBeNull()
				expect(cache.removeCalls).toContain(uniqueKey)
			} finally {
				getSpy.mockRestore()
				warnSpy.mockRestore()
			}
		})
	})

	describe('TASK-147-02: Single keyProvider invocation in strict mode', () => {
		it('invokes async and sync keyProvider exactly once per envelope in CWebCryptoEncryptionProvider under strict: true', async () => {
			const raw32 = new Uint8Array(crypto.randomBytes(32))
			const encProvider = new CWebCryptoEncryptionProvider(raw32)
			const envelope = await encProvider.encrypt({ value: 'webcrypto-strict-once' }, { strict: true })
			expect(envelope.kdf).toBeUndefined()

			const asyncKeyProvider = vi.fn(async () => raw32)
			const asyncDecProvider = new CWebCryptoEncryptionProvider(asyncKeyProvider)
			expect(await asyncDecProvider.decrypt(envelope, { strict: true })).toEqual({ value: 'webcrypto-strict-once' })
			expect(asyncKeyProvider).toHaveBeenCalledTimes(1)

			const syncKeyProvider = vi.fn(() => raw32)
			const syncDecProvider = new CWebCryptoEncryptionProvider(syncKeyProvider)
			expect(await syncDecProvider.decrypt(envelope, { strict: true })).toEqual({ value: 'webcrypto-strict-once' })
			expect(syncKeyProvider).toHaveBeenCalledTimes(1)

			// CryptoKey async provider
			const subtle = getSubtleCrypto()
			const aesKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
			const cryptoKeyEnc = await new CWebCryptoEncryptionProvider(aesKey).encrypt({ ok: 'ck' }, { strict: true })
			const asyncCryptoKeyProvider = vi.fn(async () => aesKey)
			expect(await new CWebCryptoEncryptionProvider(asyncCryptoKeyProvider).decrypt(cryptoKeyEnc, { strict: true })).toEqual({ ok: 'ck' })
			expect(asyncCryptoKeyProvider).toHaveBeenCalledTimes(1)
		})

		it('invokes keyProvider exactly once and still rejects missing-kdf passphrase envelopes with ERR_INSECURE_KDF under strict: true', async () => {
			const legacyEnvelope = {
				__encrypted: true as const,
				alg: 'AES-GCM' as const,
				ciphertext: 'dGVzdA==',
				iv: 'MDEyMzQ1Njc4OWFi'
			}

			const asyncPassProvider = vi.fn(async () => 'weak-human-passphrase')
			await expect(
				new CWebCryptoEncryptionProvider(asyncPassProvider).decrypt(legacyEnvelope, { strict: true })
			).rejects.toThrow(/ERR_INSECURE_KDF/)
			expect(asyncPassProvider).toHaveBeenCalledTimes(1)

			const syncPassProvider = vi.fn(() => 'weak-human-passphrase')
			await expect(
				new CWebCryptoEncryptionProvider(syncPassProvider).decrypt(legacyEnvelope, { strict: true })
			).rejects.toThrow(/ERR_INSECURE_KDF/)
			expect(syncPassProvider).toHaveBeenCalledTimes(1)
		})

		it('invokes async and sync keyProvider exactly once per envelope in CWebCryptoAESCBCProvider under strict: true', async () => {
			const raw64 = new Uint8Array(crypto.randomBytes(64))
			const envelope = await new CWebCryptoAESCBCProvider(raw64).encrypt({ mode: 'cbc-once' }, { strict: true })
			expect(envelope.kdf).toBeUndefined()

			const asyncCbcKey = vi.fn(async () => raw64)
			expect(await new CWebCryptoAESCBCProvider(asyncCbcKey).decrypt(envelope, { strict: true })).toEqual({ mode: 'cbc-once' })
			expect(asyncCbcKey).toHaveBeenCalledTimes(1)

			const syncCbcKey = vi.fn(() => raw64)
			expect(await new CWebCryptoAESCBCProvider(syncCbcKey).decrypt(envelope, { strict: true })).toEqual({ mode: 'cbc-once' })
			expect(syncCbcKey).toHaveBeenCalledTimes(1)
		})

		it('invokes async and sync keyProvider exactly once per envelope in CNodeCryptoEncryptionProvider under strict: true', async () => {
			const rawBuf = Buffer.from(crypto.randomBytes(32))
			const envelope = await new CNodeCryptoEncryptionProvider(rawBuf).encrypt({ mode: 'node-once' }, { strict: true })
			expect(envelope.kdf).toBeUndefined()

			const asyncNodeKey = vi.fn(async () => rawBuf)
			expect(await new CNodeCryptoEncryptionProvider(asyncNodeKey).decrypt(envelope, { strict: true })).toEqual({ mode: 'node-once' })
			expect(asyncNodeKey).toHaveBeenCalledTimes(1)

			const syncNodeKey = vi.fn(() => rawBuf)
			expect(new CNodeCryptoEncryptionProvider(syncNodeKey).decryptSync(envelope, { strict: true })).toEqual({ mode: 'node-once' })
			expect(syncNodeKey).toHaveBeenCalledTimes(1)
		})

		it('invokes async keyProvider exactly once per signed asymmetric envelope in CRSAEncryptionProvider under strict: true', async () => {
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const signingPair = await CKeyManager.generateSigningKeyPair('P-256')
			const sender = new CRSAEncryptionProvider({
				publicKey: rsaPair.publicKey,
				senderSigningPrivateKey: signingPair.privateKey
			})
			const signedEnvelope = await sender.encrypt({ msg: 'signed-once' }, { strict: true })

			const asyncRsaKeyProvider = vi.fn(async () => ({
				publicKey: rsaPair.publicKey,
				privateKey: rsaPair.privateKey
			}))
			const receiver = new CRSAEncryptionProvider({
				senderVerifyPublicKey: signingPair.publicKey
			})
			expect(
				await receiver.decrypt(signedEnvelope, { key: asyncRsaKeyProvider as any, strict: true })
			).toEqual({ msg: 'signed-once' })
			expect(asyncRsaKeyProvider).toHaveBeenCalledTimes(1)
		})
	})
})
