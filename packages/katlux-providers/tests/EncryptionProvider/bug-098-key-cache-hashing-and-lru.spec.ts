import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as crypto from 'node:crypto'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { DEFAULT_KEY_CACHE_MAX_SIZE, getSafeKeyIdentifier } from '#providers/EncryptionProvider/cryptoUtils'
import { _bidxHmacKeyCache, clearBlindIndexKeyCache } from '#providers/EncryptionProvider/keyManager/keySignatures'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import {
	ephemeralKeyDiscriminators,
	getEphemeralPassphraseDiscriminator,
	resetEphemeralDiscriminators
} from '#providers/RequestProvider/requestHelpers/requestIdentityHelpers'

function makeRawKey32(index: number): Uint8Array {
	const buf = new Uint8Array(32)
	buf[0] = index & 0xff
	buf[1] = (index >> 8) & 0xff
	buf[31] = 0xa5
	return buf
}

describe('BUG-098: Hash Raw-Key Map Keys & Bounded LRU Eviction', () => {
	beforeEach(() => {
		clearBlindIndexKeyCache()
		resetEphemeralDiscriminators()
	})

	afterEach(() => {
		clearBlindIndexKeyCache()
		resetEphemeralDiscriminators()
	})

	it('hashes passphrases in _bidxHmacKeyCache and enforces bounded LRU eviction (max 100)', async () => {
		const secret0 = 'super-secret-bidx-passphrase-0'
		const secret1 = 'super-secret-bidx-passphrase-1'

		// Use low iteration count for fast test execution
		const key0 = await CKeyManager.deriveBlindIndexHmacKey(secret0, { kdfIterations: 1000 })
		await CKeyManager.deriveBlindIndexHmacKey(secret1, { kdfIterations: 1000 })

		const keys = Array.from(_bidxHmacKeyCache.keys())
		expect(keys.every(k => !k.includes(secret0) && !k.includes(secret1))).toBe(true)
		expect(_bidxHmacKeyCache.has(`${getSafeKeyIdentifier(secret0)}:1000`)).toBe(true)

		// Fill up to DEFAULT_KEY_CACHE_MAX_SIZE (already has 2 entries: 0 and 1)
		for (let i = 2; i < DEFAULT_KEY_CACHE_MAX_SIZE; i++) {
			await CKeyManager.deriveBlindIndexHmacKey(`super-secret-bidx-passphrase-${i}`, { kdfIterations: 1000 })
		}
		expect(_bidxHmacKeyCache.size).toBe(DEFAULT_KEY_CACHE_MAX_SIZE)

		// Touch secret0 so it becomes MRU, making secret1 the LRU entry
		const key0Hit = await CKeyManager.deriveBlindIndexHmacKey(secret0, { kdfIterations: 1000 })
		expect(key0Hit).toBe(key0)

		// Insert 1 more key -> should evict secret1, keep secret0
		await CKeyManager.deriveBlindIndexHmacKey('super-secret-bidx-passphrase-extra', { kdfIterations: 1000 })
		expect(_bidxHmacKeyCache.size).toBe(DEFAULT_KEY_CACHE_MAX_SIZE)
		expect(_bidxHmacKeyCache.has(`${getSafeKeyIdentifier(secret0)}:1000`)).toBe(true)
		expect(_bidxHmacKeyCache.has(`${getSafeKeyIdentifier(secret1)}:1000`)).toBe(false)
	})

	it('hashes passphrases in ephemeralKeyDiscriminators and enforces bounded LRU eviction (max 100)', () => {
		;(globalThis as any).allowExpectedWarnings(() => {
			const pass0 = 'ephem-raw-passphrase-0'
			const pass1 = 'ephem-raw-passphrase-1'

			const id0 = getEphemeralPassphraseDiscriminator(pass0)
			const id1 = getEphemeralPassphraseDiscriminator(pass1)

			const mapKeys = Array.from(ephemeralKeyDiscriminators.keys())
			expect(mapKeys.every(k => !k.includes(pass0) && !k.includes(pass1))).toBe(true)
			expect(ephemeralKeyDiscriminators.has(getSafeKeyIdentifier(pass0))).toBe(true)

			for (let i = 2; i < DEFAULT_KEY_CACHE_MAX_SIZE; i++) {
				getEphemeralPassphraseDiscriminator(`ephem-raw-passphrase-${i}`)
			}
			expect(ephemeralKeyDiscriminators.size).toBe(DEFAULT_KEY_CACHE_MAX_SIZE)

			// Touch pass0 to refresh its LRU position
			expect(getEphemeralPassphraseDiscriminator(pass0)).toBe(id0)

			// Inserting one more evicts pass1 (LRU) and keeps pass0
			getEphemeralPassphraseDiscriminator('ephem-raw-passphrase-extra')
			expect(ephemeralKeyDiscriminators.size).toBe(DEFAULT_KEY_CACHE_MAX_SIZE)
			expect(getEphemeralPassphraseDiscriminator(pass0)).toBe(id0)
			expect(getEphemeralPassphraseDiscriminator(pass1)).not.toBe(id1)
		})
	})

	it('enforces bounded LRU eviction (max 100) on CWebCryptoEncryptionProvider._keyringCache', async () => {
		const provider = new CWebCryptoEncryptionProvider(makeRawKey32(0))
		const cache = (provider as any)._keyringCache as Map<string, any>

		const raw0 = makeRawKey32(0)
		const raw1 = makeRawKey32(1)
		await provider.encrypt({ n: 0 }, { key: raw0 })
		await provider.encrypt({ n: 1 }, { key: raw1 })

		for (let i = 2; i < DEFAULT_KEY_CACHE_MAX_SIZE; i++) {
			await provider.encrypt({ n: i }, { key: makeRawKey32(i) })
		}
		expect(cache.size).toBe(DEFAULT_KEY_CACHE_MAX_SIZE)

		// Touch raw0 so raw1 becomes LRU
		await provider.encrypt({ n: 0 }, { key: raw0 })

		// Insert 101st key -> evicts raw1, keeps raw0
		await provider.encrypt({ n: 100 }, { key: makeRawKey32(100) })
		expect(cache.size).toBe(DEFAULT_KEY_CACHE_MAX_SIZE)
		expect(cache.has(getSafeKeyIdentifier(raw0))).toBe(true)
		expect(cache.has(getSafeKeyIdentifier(raw1))).toBe(false)
	})

	it('enforces bounded LRU eviction (max 100) and zeroes evicted buffers on CNodeCryptoEncryptionProvider._keyringCache', () => {
		const provider = new CNodeCryptoEncryptionProvider(Buffer.from(makeRawKey32(0)))
		const cache = (provider as any)._keyringCache as Map<string, { key: Buffer }>

		const raw0 = Buffer.from(makeRawKey32(0))
		const raw1 = Buffer.from(makeRawKey32(1))
		provider.encryptSync({ n: 0 }, { key: raw0 })
		provider.encryptSync({ n: 1 }, { key: raw1 })

		const entry1 = cache.get(getSafeKeyIdentifier(raw1))!
		expect(entry1.key.equals(raw1)).toBe(true)

		for (let i = 2; i < DEFAULT_KEY_CACHE_MAX_SIZE; i++) {
			provider.encryptSync({ n: i }, { key: Buffer.from(makeRawKey32(i)) })
		}
		expect(cache.size).toBe(DEFAULT_KEY_CACHE_MAX_SIZE)

		// Touch raw0 so raw1 becomes LRU
		provider.encryptSync({ n: 0 }, { key: raw0 })

		// Insert 101st key -> evicts raw1, zeroes its cached buffer, and keeps raw0
		provider.encryptSync({ n: 100 }, { key: Buffer.from(crypto.randomBytes(32)) })
		expect(cache.size).toBe(DEFAULT_KEY_CACHE_MAX_SIZE)
		expect(cache.has(getSafeKeyIdentifier(raw0))).toBe(true)
		expect(cache.has(getSafeKeyIdentifier(raw1))).toBe(false)
		expect(entry1.key.every(b => b === 0)).toBe(true)
	})
})

