import { describe, it, expect } from 'vitest'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CSearchIndex } from '#providers/EncryptionProvider/CSearchIndex'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { getSubtleCrypto, textEncoder } from '#providers/EncryptionProvider/cryptoUtils'

describe('BUG-030: Blind Index Dedicated HMAC Key & Domain Separation', () => {
	const dataKey = 'data-aes-gcm-master-passphrase-32b!'
	const hmacSecret = 'dedicated-blind-index-passphrase'

	describe('1. Mandatory Domain-Separated Key Derivation', () => {
		it('derives string passphrase via HKDF domain separation instead of raw HMAC import', async () => {
			const subtle = getSubtleCrypto()

			// Compute token using the provider with string passphrase
			const cipher = new CWebCryptoEncryptionProvider(dataKey, { hmacKey: hmacSecret })
			const bidxToken = await cipher.computeBlindIndex('admin@corp.com')
			expect(bidxToken).toMatch(/^[0-9a-f]{64}$/)

			// Compute raw unstretched HMAC using the raw passphrase bytes (the vulnerable BUG-030 behavior)
			const rawKey = await subtle.importKey(
				'raw',
				textEncoder.encode(hmacSecret),
				{ name: 'HMAC', hash: 'SHA-256' },
				false,
				['sign']
			)
			const rawSig = await subtle.sign('HMAC', rawKey, textEncoder.encode('admin@corp.com'))
			const rawHmacToken = Array.from(new Uint8Array(rawSig))
				.map(b => b.toString(16).padStart(2, '0'))
				.join('')

			// The secure domain-separated token MUST NOT match the raw HMAC token
			expect(bidxToken).not.toBe(rawHmacToken)

			// The hardened token MUST NOT match vulnerable single-round HKDF token (which had zero work factor)
			const baseKeySingleHkdf = await subtle.importKey(
				'raw',
				textEncoder.encode(hmacSecret),
				'HKDF',
				false,
				['deriveKey']
			)
			const singleHkdfKey = await subtle.deriveKey(
				{
					name: 'HKDF',
					hash: 'SHA-256',
					salt: textEncoder.encode('katlux-blind-index-salt-v1'),
					info: textEncoder.encode('katlux-blind-index')
				},
				baseKeySingleHkdf,
				{ name: 'HMAC', hash: 'SHA-256', length: 256 },
				false,
				['sign']
			)
			const singleHkdfSig = await subtle.sign('HMAC', singleHkdfKey, textEncoder.encode('admin@corp.com'))
			const singleHkdfToken = Array.from(new Uint8Array(singleHkdfSig))
				.map(b => b.toString(16).padStart(2, '0'))
				.join('')
			expect(bidxToken).not.toBe(singleHkdfToken)

			// Verify that manually applying PBKDF2 -> HKDF with info 'katlux-blind-index' and type prefix yields the exact expected token
			const baseKey = await subtle.importKey(
				'raw',
				textEncoder.encode(hmacSecret),
				'PBKDF2',
				false,
				['deriveBits']
			)
			const masterBits = await subtle.deriveBits(
				{
					name: 'PBKDF2',
					salt: textEncoder.encode('katlux-blind-index-salt-v1'),
					iterations: 600_000,
					hash: 'SHA-256'
				},
				baseKey,
				256
			)
			const hkdfKey = await subtle.importKey(
				'raw',
				masterBits,
				'HKDF',
				false,
				['deriveKey']
			)
			const expectedHmacKey = await subtle.deriveKey(
				{
					name: 'HKDF',
					hash: 'SHA-256',
					salt: textEncoder.encode('katlux-blind-index-salt-v1'),
					info: textEncoder.encode('katlux-blind-index')
				},
				hkdfKey,
				{ name: 'HMAC', hash: 'SHA-256', length: 256 },
				false,
				['sign']
			)
			// Expect length-prefixed HMAC framing: len(kid):kid|len(field):field|len(type):type|len(val):val
			const expectedInput = '0:|0:|2:eq|14:admin@corp.com'
			const expectedSig = await subtle.sign('HMAC', expectedHmacKey, textEncoder.encode(expectedInput))
			const expectedToken = Array.from(new Uint8Array(expectedSig))
				.map(b => b.toString(16).padStart(2, '0'))
				.join('')

			expect(bidxToken).toBe(expectedToken)
		})

		it('produces identical tokens across CWebCrypto, CNodeCrypto, and CSearchIndex', async () => {
			const webCipher = new CWebCryptoEncryptionProvider(dataKey, { hmacKey: hmacSecret })
			const nodeCipher = new CNodeCryptoEncryptionProvider(dataKey, { hmacKey: hmacSecret })
			const searchIndex = new CSearchIndex(hmacSecret, ['email'])

			const term = 'Alice.Smith@Domain.Org'
			const webToken = await webCipher.computeBlindIndex(term)
			const nodeToken = await nodeCipher.computeBlindIndex(term)
			const indexToken = await searchIndex.computeBlindIndex(term)

			expect(webToken).toBe(nodeToken)
			expect(webToken).toBe(indexToken)
			expect(webToken.length).toBe(64)
		})

		it('supports native CryptoKey without re-deriving', async () => {
			const subtle = getSubtleCrypto()
			const nativeHmacKey = await subtle.generateKey(
				{ name: 'HMAC', hash: 'SHA-256' },
				true,
				['sign']
			)

			const derived = await CKeyManager.deriveBlindIndexHmacKey(nativeHmacKey)
			expect(derived).toBe(nativeHmacKey)

			const token = await CKeyManager.computeBlindIndex('test-value', nativeHmacKey)
			expect(token).toMatch(/^[0-9a-f]{64}$/)
		})

		it('rejects non-HMAC CryptoKeys with ERR_BIDX_INVALID_KEY_TYPE', async () => {
			const subtle = getSubtleCrypto()
			const aesKey = await subtle.generateKey(
				{ name: 'AES-GCM', length: 256 },
				true,
				['encrypt', 'decrypt']
			)

			await expect(
				CKeyManager.deriveBlindIndexHmacKey(aesKey)
			).rejects.toThrow(/ERR_BIDX_INVALID_KEY_TYPE/)
		})
	})

	describe('2. Elimination of Unchecked Default Key Fallback', () => {
		it('throws ERR_BIDX_MISSING_HMAC_KEY when computeBlindIndex is called without hmacKey', async () => {
			const cipher = new CWebCryptoEncryptionProvider(dataKey) // No hmacKey configured

			await expect(
				cipher.computeBlindIndex('sensitive-term')
			).rejects.toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)
		})

		it('throws ERR_BIDX_MISSING_HMAC_KEY in CNodeCryptoEncryptionProvider when hmacKey is missing', async () => {
			const cipher = new CNodeCryptoEncryptionProvider(dataKey)

			await expect(
				cipher.computeBlindIndex('sensitive-term')
			).rejects.toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)
		})

		it('throws ERR_BIDX_MISSING_HMAC_KEY when CSearchIndex is instantiated without keyMaterial', () => {
			expect(
				() => new CSearchIndex(undefined as any, ['field'])
			).toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)

			expect(
				() => new CSearchIndex('' as any, ['field'])
			).toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)
		})

		it('throws ERR_BIDX_MISSING_HMAC_KEY when DataProvider enables searchIndex without hmacKey', () => {
			expect(() => {
				new CFlatClientDataProvider({
					idKey: 'id',
					encryption: {
						enabled: true,
						key: dataKey,
						fields: ['name'],
						searchIndex: true // missing hmacKey
					}
				})
			}).toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)
		})

		it('succeeds when hmacKey is explicitly configured on provider or DataProvider', async () => {
			const cipher = new CWebCryptoEncryptionProvider(dataKey)
			cipher.setHmacKey(hmacSecret)

			const token = await cipher.computeBlindIndex('term')
			expect(token).toMatch(/^[0-9a-f]{64}$/)

			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				encryption: {
					enabled: true,
					key: dataKey,
					hmacKey: hmacSecret,
					fields: ['name'],
					blindIndexFields: ['name'],
					searchIndex: true
				}
			})
			expect(provider.searchIndex).toBeDefined()
		})
	})
})
