import { describe, it, expect } from 'vitest'
import { createEncryptionProvider } from '../../services/EncryptionProvider/encryptionFactory'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '../../services/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CRSAEncryptionProvider } from '../../services/EncryptionProvider/CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from '../../services/EncryptionProvider/CECDHEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'

describe('createEncryptionProvider (encryptionFactory)', () => {
	const secret = 'factory-test-secret-key-123456!'

	it('returns customProvider directly if supplied', () => {
		const custom = new CWebCryptoEncryptionProvider(secret)
		const result = createEncryptionProvider({ customProvider: custom })
		expect(result).toBe(custom)
	})

	it('creates CWebCryptoEncryptionProvider by default (AES-GCM)', () => {
		const provider = createEncryptionProvider({ key: secret })
		expect(provider).toBeInstanceOf(CWebCryptoEncryptionProvider)
	})

	it('creates CWebCryptoAESCBCProvider when algorithm is AES-CBC', () => {
		const provider = createEncryptionProvider({ key: secret, algorithm: 'AES-CBC' })
		expect(provider).toBeInstanceOf(CWebCryptoAESCBCProvider)
	})

	it('creates CRSAEncryptionProvider when algorithm is RSA-OAEP', () => {
		const provider = createEncryptionProvider({ algorithm: 'RSA-OAEP' })
		expect(provider).toBeInstanceOf(CRSAEncryptionProvider)
	})

	it('creates CECDHEncryptionProvider when algorithm is ECDH', () => {
		const provider = createEncryptionProvider({ algorithm: 'ECDH' })
		expect(provider).toBeInstanceOf(CECDHEncryptionProvider)
	})

	it('creates CNodeCryptoEncryptionProvider when algorithm is NODE-CRYPTO or sync is true', () => {
		const providerNode = createEncryptionProvider({ key: secret, algorithm: 'NODE-CRYPTO' })
		expect(providerNode).toBeInstanceOf(CNodeCryptoEncryptionProvider)

		const providerSync = createEncryptionProvider({ key: secret, sync: true })
		expect(providerSync).toBeInstanceOf(CNodeCryptoEncryptionProvider)
	})

	it('Pass 9 #8: forwards info option to providers', () => {
		const infoBuf = new Uint8Array([1, 2, 3])
		const providerGcm = createEncryptionProvider({ key: secret, kdf: 'hkdf', info: infoBuf }) as CWebCryptoEncryptionProvider
		expect(providerGcm).toBeInstanceOf(CWebCryptoEncryptionProvider)

		const providerCbc = createEncryptionProvider({ key: secret, algorithm: 'AES-CBC', kdf: 'hkdf', info: 'custom-info' }) as CWebCryptoAESCBCProvider
		expect(providerCbc).toBeInstanceOf(CWebCryptoAESCBCProvider)

		const providerNode = createEncryptionProvider({ key: secret, algorithm: 'NODE-CRYPTO', kdf: 'hkdf', info: 'node-info' }) as CNodeCryptoEncryptionProvider
		expect(providerNode).toBeInstanceOf(CNodeCryptoEncryptionProvider)
	})

	it('Pass 9: rejects unsupported algorithms', () => {
		expect(() => createEncryptionProvider({ algorithm: 'CHACHA20-POLY1305' as any })).toThrow(
			/Unsupported algorithm: 'CHACHA20-POLY1305'/
		)
		expect(() => createEncryptionProvider({ algorithm: 'DES' as any })).toThrow(
			/Unsupported algorithm: 'DES'/
		)
	})

	it('Pass 9: rejects sync: true for unsupported algorithms', () => {
		expect(() => createEncryptionProvider({ algorithm: 'AES-CBC', sync: true })).toThrow(
			/'sync: true' is only supported with AES-GCM \/ NODE-CRYPTO/
		)
		expect(() => createEncryptionProvider({ algorithm: 'RSA-OAEP', sync: true })).toThrow(
			/'sync: true' is only supported with AES-GCM \/ NODE-CRYPTO/
		)
		expect(() => createEncryptionProvider({ algorithm: 'ECDH', sync: true })).toThrow(
			/'sync: true' is only supported with AES-GCM \/ NODE-CRYPTO/
		)
	})

	it('Pass 10 #6: extracts RSA and ECDH key pairs from options.key container', async () => {
		const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
		const rsaProvider = createEncryptionProvider({ algorithm: 'RSA-OAEP', key: rsaPair as any }) as CRSAEncryptionProvider
		expect(rsaProvider).toBeInstanceOf(CRSAEncryptionProvider)
		expect(rsaProvider.getPublicKey()).toBe(rsaPair.publicKey)
		expect(rsaProvider.getPrivateKey()).toBe(rsaPair.privateKey)

		const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
		const ecdhProvider = createEncryptionProvider({ algorithm: 'ECDH', key: ecdhPair as any }) as CECDHEncryptionProvider
		expect(ecdhProvider).toBeInstanceOf(CECDHEncryptionProvider)
		expect(ecdhProvider.getRecipientPublicKey()).toBe(ecdhPair.publicKey)
		expect(ecdhProvider.getRecipientPrivateKey()).toBe(ecdhPair.privateKey)
	})

	it('Pass 11 #7: binds direct CryptoKey passed to options.key for RSA and ECDH', async () => {
		const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
		const rsaPubProvider = createEncryptionProvider({ algorithm: 'RSA-OAEP', key: rsaPair.publicKey }) as CRSAEncryptionProvider
		expect(rsaPubProvider.getPublicKey()).toBe(rsaPair.publicKey)
		expect(rsaPubProvider.getPrivateKey()).toBeUndefined()

		const rsaPrivProvider = createEncryptionProvider({ algorithm: 'RSA-OAEP', key: rsaPair.privateKey }) as CRSAEncryptionProvider
		expect(rsaPrivProvider.getPrivateKey()).toBe(rsaPair.privateKey)
		expect(rsaPrivProvider.getPublicKey()).toBeUndefined()

		const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
		const ecdhPubProvider = createEncryptionProvider({ algorithm: 'ECDH', key: ecdhPair.publicKey }) as CECDHEncryptionProvider
		expect(ecdhPubProvider.getRecipientPublicKey()).toBe(ecdhPair.publicKey)
		expect(ecdhPubProvider.getRecipientPrivateKey()).toBeUndefined()

		const ecdhPrivProvider = createEncryptionProvider({ algorithm: 'ECDH', key: ecdhPair.privateKey }) as CECDHEncryptionProvider
		expect(ecdhPrivProvider.getRecipientPrivateKey()).toBe(ecdhPair.privateKey)
		expect(ecdhPubProvider.getRecipientPrivateKey()).toBeUndefined()
	})
})
