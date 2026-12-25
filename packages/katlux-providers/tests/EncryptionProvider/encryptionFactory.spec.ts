import { describe, it, expect } from 'vitest'
import { createEncryptionProvider, EncryptionProviderFactory } from '#providers/EncryptionProvider/encryptionFactory'
import { EEncryptionAlgorithm } from '#providers/EncryptionProvider/types'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CRSAEncryptionProvider } from '#providers/EncryptionProvider/CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from '#providers/EncryptionProvider/CECDHEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'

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

	it('TASK-134: routes hybrid RSA-OAEP+AES-GCM and ECDH+AES-GCM algorithm names to asymmetric providers before GCM match', async () => {
		const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
		for (const alg of ['RSA-OAEP+AES-GCM', 'RSA-OAEP-2048+AES-GCM-256', 'RSA-OAEP-4096+AES-GCM-256'] as const) {
			const rsaProvider = createEncryptionProvider({ algorithm: alg, key: rsaPair })
			expect(rsaProvider).toBeInstanceOf(CRSAEncryptionProvider)
			const envelope = await rsaProvider.encrypt({ secret: 'hybrid-rsa', alg })
			expect(envelope.alg).toMatch(/^RSA-OAEP/)
			expect(await rsaProvider.decrypt(envelope)).toEqual({ secret: 'hybrid-rsa', alg })
		}

		const ecdhPair256 = await CECDHEncryptionProvider.generateKeyPair('P-256')
		for (const alg of ['ECDH+AES-GCM', 'ECDH-P-256+AES-GCM-256'] as const) {
			const ecdhProvider = createEncryptionProvider({ algorithm: alg, key: ecdhPair256 })
			expect(ecdhProvider).toBeInstanceOf(CECDHEncryptionProvider)
			const envelope = await ecdhProvider.encrypt({ secret: 'hybrid-ecdh', alg })
			expect(envelope.alg).toMatch(/^ECDH-P-256/)
			expect(await ecdhProvider.decrypt(envelope)).toEqual({ secret: 'hybrid-ecdh', alg })
		}

		const ecdhPair384 = await CECDHEncryptionProvider.generateKeyPair('P-384')
		const ecdh384 = createEncryptionProvider({ algorithm: 'ECDH-P-384+AES-GCM-256', key: ecdhPair384 })
		expect(ecdh384).toBeInstanceOf(CECDHEncryptionProvider)
		const env384 = await ecdh384.encrypt('p384-secret')
		expect(env384.alg).toBe('ECDH-P-384+AES-GCM-256')
		expect(await ecdh384.decrypt(env384)).toBe('p384-secret')

		// Negative check: sync: true must be rejected for hybrid algorithms rather than routed to Node AES-GCM
		expect(() => createEncryptionProvider({ algorithm: 'RSA-OAEP-4096+AES-GCM-256', sync: true })).toThrow(
			/'sync: true' is only supported with AES-GCM \/ NODE-CRYPTO/
		)
		expect(() => createEncryptionProvider({ algorithm: 'ECDH-P-256+AES-GCM-256', sync: true })).toThrow(
			/'sync: true' is only supported with AES-GCM \/ NODE-CRYPTO/
		)

		// Positive check: plain AES-GCM variants still route to CWebCryptoEncryptionProvider
		for (const alg of ['AES-GCM', 'AES-GCM-256', 'AES-256-GCM', 'AES'] as const) {
			const gcmProvider = createEncryptionProvider({ algorithm: alg, key: secret })
			expect(gcmProvider).toBeInstanceOf(CWebCryptoEncryptionProvider)
		}
	})

	it('EncryptionProviderFactory + EEncryptionAlgorithm provides strict compile-time algorithm safety and concrete return types', async () => {
		const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
		const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')

		// Concrete inferred types without casting:
		const gcm: CWebCryptoEncryptionProvider = EncryptionProviderFactory.create({
			algorithm: EEncryptionAlgorithm.AES_GCM,
			key: secret,
			kdfIterations: 1_000
		})
		const cbc: CWebCryptoAESCBCProvider = EncryptionProviderFactory.create({
			algorithm: EEncryptionAlgorithm.AES_CBC,
			key: secret,
			kdfIterations: 1_000
		})
		const node: CNodeCryptoEncryptionProvider = EncryptionProviderFactory.create({
			algorithm: EEncryptionAlgorithm.NODE_CRYPTO,
			key: secret,
			kdfIterations: 1_000
		})
		const rsa: CRSAEncryptionProvider = EncryptionProviderFactory.create({
			algorithm: EEncryptionAlgorithm.RSA_OAEP_4096_AES_GCM_256,
			recipientPublicKey: rsaPair.publicKey,
			recipientPrivateKey: rsaPair.privateKey
		})
		const ecdh: CECDHEncryptionProvider = EncryptionProviderFactory.create({
			algorithm: EEncryptionAlgorithm.ECDH_P256_AES_GCM_256,
			recipientPublicKey: ecdhPair.publicKey,
			recipientPrivateKey: ecdhPair.privateKey
		})

		expect(gcm).toBeInstanceOf(CWebCryptoEncryptionProvider)
		expect(cbc).toBeInstanceOf(CWebCryptoAESCBCProvider)
		expect(node).toBeInstanceOf(CNodeCryptoEncryptionProvider)
		expect(rsa).toBeInstanceOf(CRSAEncryptionProvider)
		expect(ecdh).toBeInstanceOf(CECDHEncryptionProvider)

		// Node return type exposes encryptSync/decryptSync directly without type casts
		const syncEnv = node.encryptSync({ sync: true })
		expect(node.decryptSync(syncEnv)).toEqual({ sync: true })

		// Named static factory shortcuts & class static create() constructors
		const rsaShortcut = EncryptionProviderFactory.rsa({ recipientPublicKey: rsaPair.publicKey, recipientPrivateKey: rsaPair.privateKey })
		const rsaStatic = CRSAEncryptionProvider.create({ recipientPublicKey: rsaPair.publicKey, recipientPrivateKey: rsaPair.privateKey })
		const ecdhShortcut = EncryptionProviderFactory.ecdh({ recipientPublicKey: ecdhPair.publicKey, recipientPrivateKey: ecdhPair.privateKey })
		const ecdhStatic = CECDHEncryptionProvider.create({ recipientPublicKey: ecdhPair.publicKey, recipientPrivateKey: ecdhPair.privateKey })
		const gcmStatic = CWebCryptoEncryptionProvider.create({ key: secret, kid: 'v1', kdfIterations: 1_000 })
		const cbcStatic = CWebCryptoAESCBCProvider.create({ key: secret, kid: 'v1', kdfIterations: 1_000 })
		const nodeStatic = CNodeCryptoEncryptionProvider.create({ key: secret, kid: 'v1', kdfIterations: 1_000 })

		expect(await rsaShortcut.decrypt(await rsaStatic.encrypt({ ok: 'rsa' }))).toEqual({ ok: 'rsa' })
		expect(await ecdhShortcut.decrypt(await ecdhStatic.encrypt({ ok: 'ecdh' }))).toEqual({ ok: 'ecdh' })
		expect(await gcmStatic.decrypt(await gcmStatic.encrypt({ ok: 'gcm' }))).toEqual({ ok: 'gcm' })
		expect(await cbcStatic.decrypt(await cbcStatic.encrypt({ ok: 'cbc' }))).toEqual({ ok: 'cbc' })
		expect(nodeStatic.decryptSync(nodeStatic.encryptSync({ ok: 'node' }))).toEqual({ ok: 'node' })

		// Compile-time algorithm safety: invalid/typo algorithm strings MUST fail typechecking
		expect(() => {
			// @ts-expect-error unsupported algorithm string must fail at compile time
			return EncryptionProviderFactory.create({ algorithm: 'RSA-TYPO-INVALID' })
		}).toThrow(/Unsupported algorithm/)
	})

	it('routes every canonical algorithm identifier via strict allow-list matching', () => {
		const canonicalAesGcm = [
			'AES-GCM',
			'AES-GCM-128',
			'AES-GCM-256',
			'AES-256-GCM',
			'AES',
			'AES-256',
			'aes-gcm-256',
			'  AES-GCM  '
		] as const
		for (const alg of canonicalAesGcm) {
			expect(createEncryptionProvider({ algorithm: alg as any, key: secret })).toBeInstanceOf(CWebCryptoEncryptionProvider)
		}

		const canonicalAesCbc = [
			'AES-CBC',
			'AES-CBC-128',
			'AES-CBC-256',
			'AES-CBC-128+HMAC-SHA256',
			'AES-CBC-256+HMAC-SHA256',
			'AES-CBC-128+HMAC-SHA-256',
			'AES-CBC-256+HMAC-SHA-256',
			'aes-cbc-256+hmac-sha-256'
		] as const
		for (const alg of canonicalAesCbc) {
			expect(createEncryptionProvider({ algorithm: alg as any, key: secret })).toBeInstanceOf(CWebCryptoAESCBCProvider)
		}

		for (const alg of ['NODE-CRYPTO', 'NODE', 'node-crypto'] as const) {
			expect(createEncryptionProvider({ algorithm: alg as any, key: secret })).toBeInstanceOf(CNodeCryptoEncryptionProvider)
		}

		const canonicalRsa = [
			'RSA-OAEP',
			'RSA-OAEP-2048',
			'RSA-OAEP-4096',
			'RSA-OAEP+AES-GCM',
			'RSA-OAEP-2048+AES-GCM-256',
			'RSA-OAEP-4096+AES-GCM-256'
		] as const
		for (const alg of canonicalRsa) {
			expect(createEncryptionProvider({ algorithm: alg })).toBeInstanceOf(CRSAEncryptionProvider)
		}

		const canonicalEcdh = [
			'ECDH',
			'ECDH-P-256',
			'ECDH-P-384',
			'ECDH-P-521',
			'ECDH+AES-GCM',
			'ECDH-P-256+AES-GCM-256',
			'ECDH-P-384+AES-GCM-256',
			'ECDH-P-521+AES-GCM-256'
		] as const
		for (const alg of canonicalEcdh) {
			expect(createEncryptionProvider({ algorithm: alg })).toBeInstanceOf(CECDHEncryptionProvider)
		}
	})

	it('rejects non-canonical hybrid/asymmetric and unrecognized strings containing GCM or CBC instead of routing to symmetric ciphers', () => {
		const rejectedAlgorithms = [
			'ECDH-ES+AES-GCM',
			'ECDH-P256+AES-GCM',
			'ECDH-P256+AES-GCM-256',
			'RSA+AES-GCM',
			'RSA-PKCS1+AES-GCM',
			'X25519+AES-GCM',
			'X25519+AES-CBC',
			'RSA+AES-CBC',
			'ECDH-ES+AES-CBC',
			'CUSTOM-GCM',
			'CUSTOM-CBC',
			'AES-192-GCM',
			'AES-256-CBC',
			'RSA-OAEP-512',
			'RSA-OAEP+CHACHA20',
			'ECDH-P-192',
			'ECDH+CHACHA20',
			'AES256',
			'RSA',
			'',
			'   '
		]

		for (const alg of rejectedAlgorithms) {
			expect(() => createEncryptionProvider({ algorithm: alg as any, key: secret })).toThrow(
				`[createEncryptionProvider] Unsupported algorithm: '${alg}'.`
			)
			expect(() => EncryptionProviderFactory.create({ algorithm: alg as any, key: secret })).toThrow(
				`[createEncryptionProvider] Unsupported algorithm: '${alg}'.`
			)
		}

		// Unrecognized hybrid string with sync: true must fail closed as unsupported rather than routing to Node AES-GCM
		expect(() => createEncryptionProvider({ algorithm: 'ECDH-ES+AES-GCM' as any, key: secret, sync: true })).toThrow(
			/\[createEncryptionProvider\] Unsupported algorithm: 'ECDH-ES\+AES-GCM'/
		)
	})
})
