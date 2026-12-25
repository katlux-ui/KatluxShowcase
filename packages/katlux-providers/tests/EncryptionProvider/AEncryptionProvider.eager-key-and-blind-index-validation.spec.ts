import { describe, it, expect } from 'vitest'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CRSAEncryptionProvider } from '#providers/EncryptionProvider/CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from '#providers/EncryptionProvider/CECDHEncryptionProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { getSubtleCrypto } from '#providers/EncryptionProvider/cryptoUtils'

const DATA_KEY = 'data-encryption-primary-passphrase-2026!'
const HMAC_KEY = 'dedicated-blind-index-hmac-passphrase-2026!'
const ALT_HMAC_KEY = 'alternate-blind-index-hmac-passphrase-2026!'
const FAST_KDF = { kdf: 'pbkdf2' as const, kdfIterations: 1_000 }

const INVALID_KEY_SAMPLES: Array<{ label: string; value: unknown; pattern: RegExp }> = [
	{ label: 'number 0', value: 0, pattern: /ERR_INVALID_KEY_TYPE.*number/ },
	{ label: 'boolean false', value: false, pattern: /ERR_INVALID_KEY_TYPE.*boolean/ },
	{ label: 'NaN', value: Number.NaN, pattern: /ERR_INVALID_KEY_TYPE.*number/ },
	{ label: 'number 42', value: 42, pattern: /ERR_INVALID_KEY_TYPE.*number/ },
	{ label: 'boolean true', value: true, pattern: /ERR_INVALID_KEY_TYPE.*boolean/ },
	{ label: 'options bag { key, kid }', value: { key: DATA_KEY, kid: 'k1' }, pattern: /ERR_INVALID_KEY_TYPE.*options object/ },
	{ label: 'JWK object', value: { kty: 'oct', k: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' }, pattern: /ERR_INVALID_KEY_TYPE.*JWK object/ },
	{ label: 'plain object', value: { secret: DATA_KEY }, pattern: /ERR_INVALID_KEY_TYPE.*plain object/ },
	{ label: 'Date instance', value: new Date(), pattern: /ERR_INVALID_KEY_TYPE.*Date/ },
	{ label: 'Array', value: [1, 2, 3], pattern: /ERR_INVALID_KEY_TYPE.*Array/ }
]

async function createCbcKeyPair(): Promise<{ encKey: CryptoKey; macKey: CryptoKey }> {
	const subtle = getSubtleCrypto()
	const encKey = await subtle.generateKey({ name: 'AES-CBC', length: 256 }, false, ['encrypt', 'decrypt'])
	const macKey = await subtle.generateKey({ name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign', 'verify'])
	return { encKey, macKey }
}

async function createHmacCryptoKey(): Promise<CryptoKey> {
	const subtle = getSubtleCrypto()
	return await subtle.generateKey({ name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign', 'verify'])
}

describe('AEncryptionProvider', () => {
	describe('eager options.keys and setKeyring() validation', () => {
		it('rejects invalid keyring entries eagerly in options.keys and setKeyring() across symmetric providers', () => {
			for (const sample of INVALID_KEY_SAMPLES) {
				expect(() => new CWebCryptoEncryptionProvider(undefined, {
					...FAST_KDF,
					keys: { k1: sample.value as any },
					activeKid: 'k1'
				}), `GCM constructor: ${sample.label}`).toThrow(sample.pattern)

				expect(() => new CWebCryptoAESCBCProvider(undefined, {
					...FAST_KDF,
					keys: { k1: sample.value as any },
					activeKid: 'k1'
				}), `CBC constructor: ${sample.label}`).toThrow(sample.pattern)

				expect(() => new CNodeCryptoEncryptionProvider(undefined, {
					...FAST_KDF,
					keys: { k1: sample.value as any },
					activeKid: 'k1'
				}), `Node constructor: ${sample.label}`).toThrow(sample.pattern)

				const gcm = new CWebCryptoEncryptionProvider(DATA_KEY, FAST_KDF)
				gcm.setKeyring({ existing: DATA_KEY }, 'existing')
				expect(() => gcm.setKeyring({ k1: sample.value as any }, 'k1'), `GCM setKeyring: ${sample.label}`).toThrow(sample.pattern)
				expect(gcm.getKeyring()).toEqual({ existing: DATA_KEY })
				expect(gcm.getActiveKid()).toBe('existing')

				const cbc = new CWebCryptoAESCBCProvider(DATA_KEY, FAST_KDF)
				expect(() => cbc.setKeyring({ k1: sample.value as any }, 'k1'), `CBC setKeyring: ${sample.label}`).toThrow(sample.pattern)

				const node = new CNodeCryptoEncryptionProvider(DATA_KEY, FAST_KDF)
				expect(() => node.setKeyring({ k1: sample.value as any }, 'k1'), `Node setKeyring: ${sample.label}`).toThrow(sample.pattern)
			}
		})

		it('rejects non-record/array keyring containers eagerly in options.keys and setKeyring()', () => {
			for (const badContainer of [null, 0, false, 'not-a-keyring', ['raw']]) {
				expect(() => new CWebCryptoEncryptionProvider(DATA_KEY, {
					...FAST_KDF,
					keys: badContainer as any
				})).toThrow(/ERR_INVALID_KEY_TYPE/)

				const gcm = new CWebCryptoEncryptionProvider(DATA_KEY, FAST_KDF)
				expect(() => gcm.setKeyring(badContainer as any)).toThrow(/ERR_INVALID_KEY_TYPE/)
			}
		})

		it('allows { encKey, macKey } keyring entries in CWebCryptoAESCBCProvider and rejects them in non-CBC providers', async () => {
			const cbcPair = await createCbcKeyPair()

			expect(() => new CWebCryptoEncryptionProvider(undefined, {
				...FAST_KDF,
				keys: { k1: cbcPair as any },
				activeKid: 'k1'
			})).toThrow(/ERR_INVALID_KEY_TYPE/)

			expect(() => new CNodeCryptoEncryptionProvider(undefined, {
				...FAST_KDF,
				keys: { k1: cbcPair as any },
				activeKid: 'k1'
			})).toThrow(/ERR_INVALID_KEY_TYPE/)

			const cbcFromCtor = new CWebCryptoAESCBCProvider(undefined, {
				...FAST_KDF,
				keys: { k1: cbcPair as any },
				activeKid: 'k1'
			})
			const env = await cbcFromCtor.encrypt('cbc-keyring-pair-ok')
			expect(await cbcFromCtor.decrypt(env)).toBe('cbc-keyring-pair-ok')

			const cbcViaSetter = new CWebCryptoAESCBCProvider(undefined, FAST_KDF)
			cbcViaSetter.setKeyring({ k1: cbcPair as any }, 'k1')
			expect(await cbcViaSetter.decrypt(env)).toBe('cbc-keyring-pair-ok')
		})

		it('allows asymmetric key pairs in RSA/ECDH keyrings and rejects them in symmetric providers or when malformed', async () => {
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')

			expect(() => new CWebCryptoEncryptionProvider(undefined, {
				...FAST_KDF,
				keys: { k1: rsaPair },
				activeKid: 'k1'
			})).toThrow(/ERR_INVALID_KEY_TYPE/)

			expect(() => new CWebCryptoAESCBCProvider(undefined, {
				...FAST_KDF,
				keys: { k1: rsaPair },
				activeKid: 'k1'
			})).toThrow(/ERR_INVALID_KEY_TYPE/)

			expect(() => new CRSAEncryptionProvider({
				keys: { k1: { publicKey: 'not-a-cryptokey' } as any },
				activeKid: 'k1'
			})).toThrow(/ERR_INVALID_KEY_TYPE/)

			expect(() => new CRSAEncryptionProvider({
				keys: { k1: { publicKey: rsaPair.publicKey, key: DATA_KEY } as any },
				activeKid: 'k1'
			})).toThrow(/ERR_INVALID_KEY_TYPE/)

			expect(() => new CECDHEncryptionProvider({
				keys: { k1: 123 as any },
				activeKid: 'k1'
			})).toThrow(/ERR_INVALID_KEY_TYPE/)

			const rsa = new CRSAEncryptionProvider({
				keys: { k1: rsaPair, k2: (() => rsaPair) as any },
				activeKid: 'k1'
			})
			const rsaEnv = await rsa.encrypt('rsa-keyring-ok')
			expect(await rsa.decrypt(rsaEnv)).toBe('rsa-keyring-ok')

			const ecdh = new CECDHEncryptionProvider({
				keys: { k1: ecdhPair },
				activeKid: 'k1'
			})
			ecdh.setKeyring({ k1: { recipientPublicKey: ecdhPair.publicKey, recipientPrivateKey: ecdhPair.privateKey } as any }, 'k1')
			const ecdhEnv = await ecdh.encrypt('ecdh-keyring-ok')
			expect(await ecdh.decrypt(ecdhEnv)).toBe('ecdh-keyring-ok')
		})

		it('accepts valid string, Uint8Array, ArrayBuffer, CryptoKey, function, and empty keyrings', async () => {
			const rawBytes = new Uint8Array(32).fill(0x5a)
			const rawBuffer = new Uint8Array(32).fill(0x3c).buffer
			const aesKey = await getSubtleCrypto().generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])

			const gcm = new CWebCryptoEncryptionProvider(undefined, {
				...FAST_KDF,
				keys: {
					str: DATA_KEY,
					bytes: rawBytes,
					buf: rawBuffer,
					ck: aesKey,
					fn: () => DATA_KEY
				},
				activeKid: 'str'
			})
			const env = await gcm.encrypt('valid-keyring')
			expect(await gcm.decrypt(env)).toBe('valid-keyring')

			gcm.setKeyring({}, 'str')
			expect(gcm.getKeyring()).toEqual({})
		})
	})

	describe('eager options.hmacKey and setHmacKey() validation', () => {
		it('rejects invalid hmacKey values eagerly in constructor options and setHmacKey()', async () => {
			const cbcPair = await createCbcKeyPair()
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const allInvalidHmac = [
				...INVALID_KEY_SAMPLES,
				{ label: 'CBC key pair', value: cbcPair, pattern: /ERR_INVALID_KEY_TYPE/ },
				{ label: 'asymmetric key pair', value: rsaPair, pattern: /ERR_INVALID_KEY_TYPE/ }
			]

			for (const sample of allInvalidHmac) {
				expect(() => new CWebCryptoEncryptionProvider(DATA_KEY, {
					...FAST_KDF,
					hmacKey: sample.value as any
				}), `constructor hmacKey: ${sample.label}`).toThrow(sample.pattern)

				const provider = new CWebCryptoEncryptionProvider(DATA_KEY, {
					...FAST_KDF,
					hmacKey: HMAC_KEY
				})
				expect(() => provider.setHmacKey(sample.value as any), `setHmacKey: ${sample.label}`).toThrow(sample.pattern)
				expect(provider.getHmacKey()).toBe(HMAC_KEY)
			}
		})

		it('accepts valid string, Uint8Array, ArrayBuffer, CryptoKey, and function hmacKeys and allows clearing with undefined/null', async () => {
			const rawBytes = new Uint8Array(32).fill(0x71)
			const rawBuffer = new Uint8Array(32).fill(0x72).buffer
			const nativeHmacKey = await createHmacCryptoKey()

			const provider = new CWebCryptoEncryptionProvider(DATA_KEY, {
				...FAST_KDF,
				hmacKey: HMAC_KEY
			})
			expect(await provider.computeBlindIndex('alice@example.com')).toMatch(/^[0-9a-f]{64}$/)

			provider.setHmacKey(rawBytes)
			expect(await provider.computeBlindIndex('alice@example.com')).toMatch(/^[0-9a-f]{64}$/)

			provider.setHmacKey(rawBuffer)
			expect(await provider.computeBlindIndex('alice@example.com')).toMatch(/^[0-9a-f]{64}$/)

			provider.setHmacKey(nativeHmacKey as any)
			expect(await provider.computeBlindIndex('alice@example.com')).toMatch(/^[0-9a-f]{64}$/)

			provider.setHmacKey(() => ALT_HMAC_KEY)
			expect(await provider.computeBlindIndex('alice@example.com')).toMatch(/^[0-9a-f]{64}$/)

			provider.setHmacKey(undefined as any)
			expect(provider.getHmacKey()).toBeUndefined()

			provider.setHmacKey(HMAC_KEY)
			provider.setHmacKey(null as any)
			expect(provider.getHmacKey()).toBeUndefined()
		})
	})

	describe('computeBlindIndex options disambiguation', () => {
		it('rejects options-like objects such as { key, kid } instead of misclassifying as IBlindIndexOptions or falling back to this._hmacKey', async () => {
			const provider = new CWebCryptoEncryptionProvider(DATA_KEY, {
				...FAST_KDF,
				hmacKey: HMAC_KEY
			})

			const misclassifiedObjects: Array<{ label: string; value: unknown; pattern: RegExp }> = [
				{ label: '{ key, kid }', value: { key: ALT_HMAC_KEY, kid: 'k1' }, pattern: /ERR_INVALID_KEY_TYPE.*options object/ },
				{ label: '{ key, kdfIterations }', value: { key: ALT_HMAC_KEY, kdfIterations: 1_000 }, pattern: /ERR_INVALID_KEY_TYPE.*options object/ },
				{ label: '{ keys, kid }', value: { keys: { k1: ALT_HMAC_KEY }, kid: 'k1' }, pattern: /ERR_INVALID_KEY_TYPE.*options object/ },
				{ label: '{ hmacKey, field }', value: { hmacKey: ALT_HMAC_KEY, field: 'email' }, pattern: /ERR_INVALID_KEY_TYPE.*options object/ },
				{ label: '{ algorithm, key, kid }', value: { algorithm: 'AES-GCM', key: ALT_HMAC_KEY, kid: 'k1' }, pattern: /ERR_INVALID_KEY_TYPE.*options object/ },
				{ label: 'JWK with kid', value: { kty: 'oct', k: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', kid: 'k1' }, pattern: /ERR_INVALID_KEY_TYPE.*JWK object/ },
				{ label: 'mixed unknown property with field', value: { field: 'email', secret: ALT_HMAC_KEY }, pattern: /ERR_INVALID_KEY_TYPE.*plain object/ },
				{ label: 'empty plain object', value: {}, pattern: /ERR_INVALID_KEY_TYPE.*plain object/ }
			]

			for (const sample of misclassifiedObjects) {
				await expect(
					provider.computeBlindIndex('alice@example.com', sample.value as any),
					`2-arg: ${sample.label}`
				).rejects.toThrow(sample.pattern)

				await expect(
					provider.computeBlindIndex('alice@example.com', sample.value as any, { field: 'email' }),
					`3-arg: ${sample.label}`
				).rejects.toThrow(sample.pattern)
			}

			// Explicit falsy invalid keys must also fail closed rather than falling back to this._hmacKey
			await expect(provider.computeBlindIndex('alice@example.com', 0 as any)).rejects.toThrow(/ERR_INVALID_KEY_TYPE.*number/)
			await expect(provider.computeBlindIndex('alice@example.com', false as any)).rejects.toThrow(/ERR_INVALID_KEY_TYPE.*boolean/)
			await expect(provider.computeBlindIndex('alice@example.com', Number.NaN as any)).rejects.toThrow(/ERR_INVALID_KEY_TYPE.*number/)
			await expect(provider.computeBlindIndex('alice@example.com', '')).rejects.toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)
		})

		it('supports legitimate IBlindIndexOptions objects and explicit HMAC key arguments alongside options', async () => {
			const provider = new CWebCryptoEncryptionProvider(DATA_KEY, {
				...FAST_KDF,
				hmacKey: HMAC_KEY
			})

			const derivedConfigured = await CKeyManager.deriveBlindIndexHmacKey(HMAC_KEY, { kdfIterations: 1_000 })
			const derivedAlt = await CKeyManager.deriveBlindIndexHmacKey(ALT_HMAC_KEY, { kdfIterations: 1_000 })
			const nativeHmacKey = await createHmacCryptoKey()

			// Pure IBlindIndexOptions using configured this._hmacKey
			expect(
				await provider.computeBlindIndex('Alice@Example.com', { field: 'email', type: 'eq' })
			).toBe(
				await CKeyManager.computeBlindIndex('Alice@Example.com', derivedConfigured, { field: 'email', type: 'eq' })
			)

			expect(
				await provider.computeBlindIndex('Alice@Example.com', { kid: 'k1' })
			).toBe(
				await CKeyManager.computeBlindIndex('Alice@Example.com', derivedConfigured, { kid: 'k1' })
			)

			expect(
				await provider.computeBlindIndex('İstanbul', {
					field: 'city',
					type: 'eq',
					locale: 'tr',
					asciiFold: true,
					version: 2,
					versionTag: 'v2',
					kdfIterations: 1_000,
					normalizerId: 'trim-v1',
					normalizer: (s: string) => s.trim()
				})
			).toBe(
				await CKeyManager.computeBlindIndex('İstanbul', derivedConfigured, {
					field: 'city',
					type: 'eq',
					locale: 'tr',
					asciiFold: true,
					version: 2,
					versionTag: 'v2',
					normalizerId: 'trim-v1',
					normalizer: (s: string) => s.trim()
				})
			)

			// Omitted/undefined key + explicit 3rd options arg falls back to this._hmacKey
			expect(
				await provider.computeBlindIndex('Alice@Example.com', undefined, { field: 'email' })
			).toBe(
				await CKeyManager.computeBlindIndex('Alice@Example.com', derivedConfigured, { field: 'email' })
			)

			// Explicit per-call HMAC key + 3rd options arg overrides this._hmacKey
			expect(
				await provider.computeBlindIndex('Alice@Example.com', ALT_HMAC_KEY, { field: 'email', kid: 'k2' })
			).toBe(
				await CKeyManager.computeBlindIndex('Alice@Example.com', derivedAlt, { field: 'email', kid: 'k2' })
			)

			// Explicit CryptoKey + options
			expect(
				await provider.computeBlindIndex('Alice@Example.com', nativeHmacKey, { field: 'email' })
			).toBe(
				await CKeyManager.computeBlindIndex('Alice@Example.com', nativeHmacKey, { field: 'email' })
			)

			// Explicit keyProvider callback + options
			expect(
				await provider.computeBlindIndex('Alice@Example.com', () => ALT_HMAC_KEY, { field: 'email' })
			).toBe(
				await CKeyManager.computeBlindIndex('Alice@Example.com', derivedAlt, { field: 'email' })
			)
		})
	})
})
