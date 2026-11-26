import { describe, it, expect, expectTypeOf } from 'vitest'
import {
	PROVIDER_CONSTRUCTOR_OPTION_KEYS,
	ENCRYPTION_CONTEXT_KEYS,
	pickProviderOptions,
	pickEncryptionContext,
	createEncryptionProvider,
	CWebCryptoEncryptionProvider,
	CWebCryptoAESCBCProvider,
	CNodeCryptoEncryptionProvider,
	CRSAEncryptionProvider,
	CECDHEncryptionProvider,
	CMemoryKeyPinningStore,
	type IBaseEncryptionProviderOptions,
	type IEncryptionOperationOptions,
	type IEncryptionContext,
	type IProviderEncryptionOptions,
	type ICWebCryptoOptions,
	type ICWebCryptoAESCBCOptions,
	type ICNodeCryptoOptions
} from '#providers/EncryptionProvider/index'
import { buildEncryptionContext } from '#providers/DataProvider/encryptionHelpers'
import { buildRequestEncryptionContext } from '#providers/RequestProvider/requestHelpers/requestIdentityHelpers'

describe('TASK-118: EncryptionProvider Type Alignment & Option-Forwarding Drift Guards', () => {
	it('maintains compile-time exhaustive key coverage across option interfaces and key tuples', () => {
		expectTypeOf<
			Exclude<keyof IBaseEncryptionProviderOptions, (typeof PROVIDER_CONSTRUCTOR_OPTION_KEYS)[number]>
		>().toBeNever()

		expectTypeOf<
			Exclude<keyof IEncryptionOperationOptions, (typeof ENCRYPTION_CONTEXT_KEYS)[number]>
		>().toBeNever()

		expectTypeOf<
			Exclude<keyof IEncryptionContext, 'url' | 'method' | 'isServer' | (typeof ENCRYPTION_CONTEXT_KEYS)[number]>
		>().toBeNever()

		expectTypeOf<ICWebCryptoOptions>().toMatchTypeOf<IBaseEncryptionProviderOptions>()
		expectTypeOf<ICWebCryptoAESCBCOptions>().toMatchTypeOf<IBaseEncryptionProviderOptions>()
		expectTypeOf<ICNodeCryptoOptions>().toMatchTypeOf<IBaseEncryptionProviderOptions>()
	})

	it('omits undefined keys in pickProviderOptions and pickEncryptionContext so spreads never clobber defaults', () => {
		const sparseOptions: IProviderEncryptionOptions = {
			enabled: true,
			strict: undefined,
			kid: undefined,
			keyId: 'fallback-key-id',
			maxSaltDerivations: undefined,
			allowInsecureKdf: false
		}

		const pickedProvider = pickProviderOptions(sparseOptions)
		expect('strict' in pickedProvider).toBe(false)
		expect('maxSaltDerivations' in pickedProvider).toBe(false)
		expect(pickedProvider.kid).toBe('fallback-key-id')
		expect(pickedProvider.keyId).toBe('fallback-key-id')
		expect(pickedProvider.allowInsecureKdf).toBe(false)

		const dataCtx = buildEncryptionContext(sparseOptions, '/api/records')
		expect('strict' in dataCtx).toBe(false)
		expect('maxSaltDerivations' in dataCtx).toBe(false)
		expect(dataCtx.url).toBe('/api/records')
		expect(dataCtx.allowInsecureKdf).toBe(false)

		const mergedWithDefaults: IEncryptionContext = {
			strict: true,
			maxSaltDerivations: 5,
			...dataCtx
		}
		expect(mergedWithDefaults.strict).toBe(true)
		expect(mergedWithDefaults.maxSaltDerivations).toBe(5)

		const emptyDataCtx = buildEncryptionContext(undefined)
		expect(Object.keys(emptyDataCtx)).toEqual([])

		const reqCtx = buildRequestEncryptionContext(sparseOptions, '/api/req', 'POST', true)
		expect('strict' in reqCtx).toBe(false)
		expect(reqCtx.url).toBe('/api/req')
		expect(reqCtx.method).toBe('POST')
		expect(reqCtx.isServer).toBe(true)
	})

	it('forwards unique sentinel values for every ENCRYPTION_CONTEXT_KEYS entry via buildEncryptionContext and buildRequestEncryptionContext', () => {
		const sentinelKeyring = { 'sentinel-kid': 'sentinel-keyring-secret' }
		const sentinelAllowedKids = ['sentinel-kid', 'sentinel-kid-2']
		const sentinelAllowedAlgs = ['AES-GCM', 'RSA-OAEP']
		const sentinelFields = ['sentinelFieldA', 'sentinelFieldB']
		const sentinelUnencryptedFields = ['id', '_sentinelMeta']
		const sentinelOnDecryptError = () => 'sentinel-decrypt-fallback'
		const sentinelAadFields = ['tenantId', 'version']
		const sentinelAadStripQueryParams = ['_t', 'utm_*']
		const sentinelKdfSalt = new Uint8Array([11, 22, 33, 44])
		const sentinelInfo = new Uint8Array([55, 66, 77, 88])
		const sentinelPinningStore = new CMemoryKeyPinningStore()
		const sentinelPinningOptions = { clockSkewMs: 12_345 }
		const sentinelPub = { type: 'public', algorithm: { name: 'RSA-OAEP' } } as unknown as CryptoKey
		const sentinelPriv = { type: 'private', algorithm: { name: 'RSA-OAEP' } } as unknown as CryptoKey
		const sentinelRecipPub = { type: 'public', algorithm: { name: 'ECDH', namedCurve: 'P-384' } } as unknown as CryptoKey
		const sentinelRecipPriv = { type: 'private', algorithm: { name: 'ECDH', namedCurve: 'P-384' } } as unknown as CryptoKey
		const sentinelSignPriv = { type: 'private', algorithm: { name: 'ECDSA' } } as unknown as CryptoKey
		const sentinelVerifyPub = { type: 'public', algorithm: { name: 'ECDSA' } } as unknown as CryptoKey

		const sentinelOptions: Required<Pick<IProviderEncryptionOptions, (typeof ENCRYPTION_CONTEXT_KEYS)[number]>> & IProviderEncryptionOptions = {
			enabled: true,
			keys: sentinelKeyring,
			activeKid: 'sentinel-active-kid',
			kid: 'sentinel-kid',
			keyId: 'sentinel-key-id',
			allowedKids: sentinelAllowedKids,
			allowedAlgorithms: sentinelAllowedAlgs,
			hmacKey: 'sentinel-hmac-key',
			kdf: 'hkdf',
			kdfIterations: 222_222,
			kdfHash: 'SHA-512',
			kdfSalt: sentinelKdfSalt,
			info: sentinelInfo,
			allowInsecureKdf: true,
			allowUnboundAadFallback: true,
			maxAllowedIterations: 888_888,
			maxSaltDerivations: 17,
			pinningStore: sentinelPinningStore,
			pinEntityId: 'sentinel-pin-entity',
			senderPinEntityId: 'sentinel-sender-pin-entity',
			pinningOptions: sentinelPinningOptions,
			senderSigningPrivateKey: sentinelSignPriv,
			senderVerifyPublicKey: sentinelVerifyPub,
			requireSenderSignature: true,
			recipientId: 'sentinel-recipient-id',
			signatureTtlMs: 60_000,
			maxSignatureAgeMs: 120_000,
			signatureClockSkewMs: 15_000,
			signatureNow: 1_700_000_000_000,
			key: 'sentinel-primary-key',
			bindRequestContextAad: true,
			aadStripQueryParams: sentinelAadStripQueryParams,
			fields: sentinelFields,
			unencryptedFields: sentinelUnencryptedFields,
			strict: true,
			onDecryptError: sentinelOnDecryptError,
			aad: 'sentinel-aad',
			aadFields: sentinelAadFields,
			baseAad: 'sentinel-base-aad',
			valueEncryption: false,
			publicKey: sentinelPub,
			privateKey: sentinelPriv,
			recipientPublicKey: sentinelRecipPub,
			recipientPrivateKey: sentinelRecipPriv,
			curve: 'P-384'
		}

		const directPicked = pickEncryptionContext(sentinelOptions)
		const dataCtx = buildEncryptionContext(sentinelOptions, '/api/sentinel-data', 'id')
		const reqCtx = buildRequestEncryptionContext(sentinelOptions, '/api/sentinel-req', 'PUT', true)

		for (const key of ENCRYPTION_CONTEXT_KEYS) {
			expect(directPicked[key]).toBe(sentinelOptions[key])
			expect(dataCtx[key]).toBe(sentinelOptions[key])
			expect(reqCtx[key]).toBe(sentinelOptions[key])
		}

		expect(dataCtx.url).toBe('/api/sentinel-data')
		expect(reqCtx.url).toBe('/api/sentinel-req')
		expect(reqCtx.method).toBe('PUT')
		expect(reqCtx.isServer).toBe(true)
	})

	it('forwards unique sentinel values for every PROVIDER_CONSTRUCTOR_OPTION_KEYS entry across all 5 createEncryptionProvider branches', async () => {
		const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
		const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-384')

		const sentinelAllowedKids = ['sentinel-kid-1', 'sentinel-kid-2']
		const sentinelAllowedAlgs = ['AES-GCM', 'RSA-OAEP']
		const sentinelKdfSalt = new Uint8Array([1, 2, 3, 4])
		const sentinelInfo = new Uint8Array([5, 6, 7, 8])
		const sentinelPinningStore = new CMemoryKeyPinningStore()
		const sentinelPinningOptions = { clockSkewMs: 54_321 }
		const sentinelSignPriv = { type: 'private', algorithm: { name: 'ECDSA' } } as unknown as CryptoKey
		const sentinelVerifyPub = { type: 'public', algorithm: { name: 'ECDSA' } } as unknown as CryptoKey

		const baseSentinels: Required<IBaseEncryptionProviderOptions> = {
			keys: { 'sentinel-active-kid': 'sentinel-keyring-secret' },
			activeKid: 'sentinel-active-kid',
			kid: 'sentinel-kid',
			keyId: 'sentinel-legacy-key-id',
			allowedKids: sentinelAllowedKids,
			allowedAlgorithms: sentinelAllowedAlgs,
			hmacKey: 'sentinel-distinct-hmac-key',
			kdf: 'hkdf',
			kdfIterations: 150_000,
			kdfHash: 'SHA-512',
			kdfSalt: sentinelKdfSalt,
			info: sentinelInfo,
			allowInsecureKdf: true,
			allowUnboundAadFallback: true,
			maxAllowedIterations: 750_000,
			maxSaltDerivations: 13,
			pinningStore: sentinelPinningStore,
			pinEntityId: 'sentinel-pin-entity',
			senderPinEntityId: 'sentinel-sender-pin-entity',
			pinningOptions: sentinelPinningOptions,
			senderSigningPrivateKey: sentinelSignPriv,
			senderVerifyPublicKey: sentinelVerifyPub,
			requireSenderSignature: true,
			recipientId: 'sentinel-recipient-id',
			signatureTtlMs: 60_000,
			maxSignatureAgeMs: 120_000,
			signatureClockSkewMs: 15_000,
			signatureNow: 1_700_000_000_000
		}

		const picked = pickProviderOptions(baseSentinels)
		for (const key of PROVIDER_CONSTRUCTOR_OPTION_KEYS) {
			expect(picked[key]).toBe(baseSentinels[key])
		}

		const symmetricBranches: Array<{ name: string; opts: IProviderEncryptionOptions }> = [
			{ name: 'AES-GCM (WebCrypto)', opts: { ...baseSentinels, key: 'sentinel-sym-secret', algorithm: 'AES-GCM' } },
			{ name: 'AES-CBC (WebCrypto)', opts: { ...baseSentinels, key: 'sentinel-sym-secret', algorithm: 'AES-CBC' } },
			{ name: 'NODE-CRYPTO (sync)', opts: { ...baseSentinels, key: 'sentinel-sym-secret', sync: true } }
		]

		for (const branch of symmetricBranches) {
			const provider = createEncryptionProvider(branch.opts) as any
			expect(provider.keys, branch.name).toBe(baseSentinels.keys)
			expect(provider.activeKid, branch.name).toBe(baseSentinels.activeKid)
			expect(provider._configuredKid, branch.name).toBe(baseSentinels.kid)
			expect(provider.allowedKids, branch.name).toBe(baseSentinels.allowedKids)
			expect(provider.allowedAlgorithms, branch.name).toBe(baseSentinels.allowedAlgorithms)
			expect(provider._hmacKey, branch.name).toBe(baseSentinels.hmacKey)
			expect(provider.allowInsecureKdf, branch.name).toBe(baseSentinels.allowInsecureKdf)
			expect(provider.allowUnboundAadFallback, branch.name).toBe(baseSentinels.allowUnboundAadFallback)
			expect(provider.maxAllowedIterations, branch.name).toBe(baseSentinels.maxAllowedIterations)
			expect(provider.maxSaltDerivations, branch.name).toBe(baseSentinels.maxSaltDerivations)
			expect(provider.pinningStore, branch.name).toBe(baseSentinels.pinningStore)
			expect(provider.pinEntityId, branch.name).toBe(baseSentinels.pinEntityId)
			expect(provider.senderPinEntityId, branch.name).toBe(baseSentinels.senderPinEntityId)
			expect(provider.pinningOptions, branch.name).toBe(baseSentinels.pinningOptions)
			expect(provider.senderSigningPrivateKey, branch.name).toBe(baseSentinels.senderSigningPrivateKey)
			expect(provider.senderVerifyPublicKey, branch.name).toBe(baseSentinels.senderVerifyPublicKey)
			expect(provider.requireSenderSignature, branch.name).toBe(baseSentinels.requireSenderSignature)
			expect(provider.recipientId, branch.name).toBe(baseSentinels.recipientId)
			expect(provider.signatureTtlMs, branch.name).toBe(baseSentinels.signatureTtlMs)
			expect(provider.maxSignatureAgeMs, branch.name).toBe(baseSentinels.maxSignatureAgeMs)
			expect(provider.signatureClockSkewMs, branch.name).toBe(baseSentinels.signatureClockSkewMs)
			expect(provider.signatureNow, branch.name).toBe(baseSentinels.signatureNow)
			expect(provider._defaultKdf, branch.name).toBe(baseSentinels.kdf)
			expect(provider._kdfOptions?.iterations, branch.name).toBe(baseSentinels.kdfIterations)
			expect(provider._kdfOptions?.hash, branch.name).toBe(baseSentinels.kdfHash)
			expect(provider._kdfOptions?.salt, branch.name).toBe(baseSentinels.kdfSalt)
			expect(provider._kdfOptions?.info, branch.name).toBe(baseSentinels.info)
		}

		const rsaProvider = createEncryptionProvider({
			...baseSentinels,
			keys: { 'sentinel-active-kid': rsaPair },
			algorithm: 'RSA-OAEP',
			publicKey: rsaPair.publicKey,
			privateKey: rsaPair.privateKey
		}) as any
		expect(rsaProvider).toBeInstanceOf(CRSAEncryptionProvider)
		expect(rsaProvider.getPublicKey()).toBe(rsaPair.publicKey)
		expect(rsaProvider.getPrivateKey()).toBe(rsaPair.privateKey)
		expect(rsaProvider.activeKid).toBe(baseSentinels.activeKid)
		expect(rsaProvider._configuredKid).toBe(baseSentinels.kid)
		expect(rsaProvider.allowedKids).toBe(baseSentinels.allowedKids)
		expect(rsaProvider.allowedAlgorithms).toBe(baseSentinels.allowedAlgorithms)
		expect(rsaProvider._hmacKey).toBe(baseSentinels.hmacKey)
		expect(rsaProvider.allowInsecureKdf).toBe(baseSentinels.allowInsecureKdf)
		expect(rsaProvider.allowUnboundAadFallback).toBe(baseSentinels.allowUnboundAadFallback)
		expect(rsaProvider.maxAllowedIterations).toBe(baseSentinels.maxAllowedIterations)
		expect(rsaProvider.maxSaltDerivations).toBe(baseSentinels.maxSaltDerivations)
		expect(rsaProvider.pinningStore).toBe(baseSentinels.pinningStore)
		expect(rsaProvider.pinEntityId).toBe(baseSentinels.pinEntityId)
		expect(rsaProvider.senderPinEntityId).toBe(baseSentinels.senderPinEntityId)
		expect(rsaProvider.pinningOptions).toBe(baseSentinels.pinningOptions)
		expect(rsaProvider.senderSigningPrivateKey).toBe(baseSentinels.senderSigningPrivateKey)
		expect(rsaProvider.senderVerifyPublicKey).toBe(baseSentinels.senderVerifyPublicKey)
		expect(rsaProvider.requireSenderSignature).toBe(baseSentinels.requireSenderSignature)
		expect(rsaProvider.recipientId).toBe(baseSentinels.recipientId)
		expect(rsaProvider.signatureTtlMs).toBe(baseSentinels.signatureTtlMs)
		expect(rsaProvider.maxSignatureAgeMs).toBe(baseSentinels.maxSignatureAgeMs)
		expect(rsaProvider.signatureClockSkewMs).toBe(baseSentinels.signatureClockSkewMs)
		expect(rsaProvider.signatureNow).toBe(baseSentinels.signatureNow)

		const ecdhProvider = createEncryptionProvider({
			...baseSentinels,
			keys: { 'sentinel-active-kid': ecdhPair },
			algorithm: 'ECDH',
			recipientPublicKey: ecdhPair.publicKey,
			recipientPrivateKey: ecdhPair.privateKey,
			curve: 'P-384'
		}) as any
		expect(ecdhProvider).toBeInstanceOf(CECDHEncryptionProvider)
		expect(ecdhProvider.getRecipientPublicKey()).toBe(ecdhPair.publicKey)
		expect(ecdhProvider.getRecipientPrivateKey()).toBe(ecdhPair.privateKey)
		expect(ecdhProvider.getCurve()).toBe('P-384')
		expect(ecdhProvider.activeKid).toBe(baseSentinels.activeKid)
		expect(ecdhProvider._configuredKid).toBe(baseSentinels.kid)
		expect(ecdhProvider.allowedKids).toBe(baseSentinels.allowedKids)
		expect(ecdhProvider.allowedAlgorithms).toBe(baseSentinels.allowedAlgorithms)
		expect(ecdhProvider._hmacKey).toBe(baseSentinels.hmacKey)
		expect(ecdhProvider.allowInsecureKdf).toBe(baseSentinels.allowInsecureKdf)
		expect(ecdhProvider.allowUnboundAadFallback).toBe(baseSentinels.allowUnboundAadFallback)
		expect(ecdhProvider.maxAllowedIterations).toBe(baseSentinels.maxAllowedIterations)
		expect(ecdhProvider.maxSaltDerivations).toBe(baseSentinels.maxSaltDerivations)
		expect(ecdhProvider.pinningStore).toBe(baseSentinels.pinningStore)
		expect(ecdhProvider.pinEntityId).toBe(baseSentinels.pinEntityId)
		expect(ecdhProvider.senderPinEntityId).toBe(baseSentinels.senderPinEntityId)
		expect(ecdhProvider.pinningOptions).toBe(baseSentinels.pinningOptions)
		expect(ecdhProvider.senderSigningPrivateKey).toBe(baseSentinels.senderSigningPrivateKey)
		expect(ecdhProvider.senderVerifyPublicKey).toBe(baseSentinels.senderVerifyPublicKey)
		expect(ecdhProvider.requireSenderSignature).toBe(baseSentinels.requireSenderSignature)
		expect(ecdhProvider.recipientId).toBe(baseSentinels.recipientId)
		expect(ecdhProvider.signatureTtlMs).toBe(baseSentinels.signatureTtlMs)
		expect(ecdhProvider.maxSignatureAgeMs).toBe(baseSentinels.maxSignatureAgeMs)
		expect(ecdhProvider.signatureClockSkewMs).toBe(baseSentinels.signatureClockSkewMs)
		expect(ecdhProvider.signatureNow).toBe(baseSentinels.signatureNow)

		// Verify centralized _configuredKid fallback from keyId when kid is omitted across all 5 branches
		const keyIdBranches: IProviderEncryptionOptions[] = [
			{ algorithm: 'AES-GCM', key: 'sec', keyId: 'legacy-gcm' },
			{ algorithm: 'AES-CBC', key: 'sec', keyId: 'legacy-cbc' },
			{ sync: true, key: 'sec', keyId: 'legacy-node' },
			{ algorithm: 'RSA-OAEP', key: rsaPair, keyId: 'legacy-rsa' },
			{ algorithm: 'ECDH', key: ecdhPair, keyId: 'legacy-ecdh' }
		]
		for (const opts of keyIdBranches) {
			const provider = createEncryptionProvider(opts) as any
			expect(provider._configuredKid).toBe(opts.keyId)
		}
	})
})

