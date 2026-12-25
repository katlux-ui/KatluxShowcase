import type {
	IBaseEncryptionProviderOptions,
	IEncryptedPayload,
	IEncryptionContext,
	IEncryptionOperationOptions,
	IKeyPair,
	TCbcKeyProvider,
	TKeyProvider
} from './types'
import { AEncryptionProvider, type IDecryptBatchSession, type IEncryptRecordSession } from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import { getSubtleCrypto, resolveInfoBytes, getSafeKeyIdentifier } from './cryptoUtils'
import {
	assertAsymmetricCryptoKey,
	combineCiphertextAndTag,
	decodeAndValidateAesGcmIv,
	resolveAadScheme,
	resolveAsymmetricPrivateKeyForDecrypt,
	resolveAsymmetricPublicKeyAndKid,
	resolveAsymmetricRecipientFingerprintForDecrypt
} from './encryptionHelpers'

interface IEcdhKeyMaterial extends IEncryptRecordSession {
	dataKey: CryptoKey
	epkJwk: JsonWebKey
	saltBase64: string
	alg: string
	kid?: string
	publicKey: CryptoKey
	recipientFingerprint?: string
}

interface IEcdhDecryptBatchSession extends IDecryptBatchSession {
	keyCache: Map<string, Promise<CryptoKey>>
}

export type TECDHCurve = 'P-256' | 'P-384' | 'P-521'

const CURVE_BIT_LENGTH: Record<TECDHCurve, number> = {
	'P-256': 256,
	'P-384': 384,
	'P-521': 528
}

/**
 * Modern Asymmetric / Hybrid encryption provider using ECDH (Elliptic Curve Diffie-Hellman)
 * with HKDF key derivation and AES-GCM-256 authenticated encryption.
 *
 * Implements forward-secure hybrid encryption:
 * 1. An ephemeral ECDH keypair is generated per encryption operation.
 * 2. Key agreement with recipient's ECDH public key produces a high-entropy shared secret.
 * 3. HKDF derives a 256-bit AES-GCM data key from the shared secret.
 * 4. Payload is encrypted with AES-GCM.
 * 5. Ephemeral public key (JWK) is attached to the envelope (`epk`).
 * 6. Only the recipient with the matching private key can agree with `epk` and decrypt.
 *
 * Security Advisory (Sender Authenticity): ECDH ephemeral-static hybrid encryption guarantees confidentiality
 * for the recipient, but does NOT authenticate the identity of the sender. Any party with the recipient's
 * public key can generate an ephemeral keypair and send encrypted envelopes. In multi-user / multi-tenant
 * SaaS environments requiring sender authenticity, sign payloads with a digital signature (ECDSA/Ed25519)
 * or use authenticated symmetric role keys (AES-GCM) managed via database role permissions.
 */
export class CECDHEncryptionProvider extends AEncryptionProvider<IEcdhKeyMaterial, CryptoKey, IEncryptedPayload & { iv: string; epk: JsonWebKey; salt: string }> {
	protected override _usesAsymmetricEnvelopeSignature = true
	private recipientPublicKey?: CryptoKey
	private recipientPrivateKey?: CryptoKey

	protected override _allowsAsymmetricKeyPair(): boolean {
		return true
	}

	protected override _getDefaultFallbackKey(): TKeyProvider | IKeyPair | undefined {
		return this.recipientPrivateKey
	}
	private curve: TECDHCurve

	override setDefaultKey(key: TCbcKeyProvider | IKeyPair | {
		publicKey?: CryptoKey
		privateKey?: CryptoKey
		recipientPublicKey?: CryptoKey
		recipientPrivateKey?: CryptoKey
		algorithm?: KeyAlgorithm
		type?: string
	}): void {
		if (key === undefined || key === null) {
			this.clearKeys()
			return
		}
		if (typeof key === 'object') {
			const k = key as {
				publicKey?: CryptoKey
				privateKey?: CryptoKey
				recipientPublicKey?: CryptoKey
				recipientPrivateKey?: CryptoKey
				algorithm?: KeyAlgorithm
				type?: string
			}
			if ('publicKey' in k || 'privateKey' in k || 'recipientPublicKey' in k || 'recipientPrivateKey' in k) {
				if (k.recipientPublicKey) this.setRecipientPublicKey(k.recipientPublicKey)
				if (k.publicKey) this.setRecipientPublicKey(k.publicKey)
				if (k.recipientPrivateKey) this.setRecipientPrivateKey(k.recipientPrivateKey)
				if (k.privateKey) this.setRecipientPrivateKey(k.privateKey)
				return
			}
			if (k.algorithm) {
				const cryptoKey = k as CryptoKey
				if (cryptoKey.type === 'public') {
					this.setRecipientPublicKey(cryptoKey)
					return
				}
				if (cryptoKey.type === 'private') {
					this.setRecipientPrivateKey(cryptoKey)
					return
				}
			}
		}
		throw new Error(
			'[CECDHEncryptionProvider] Use setRecipientPublicKey() and setRecipientPrivateKey() for asymmetric key management. ' +
			'setDefaultKey() is not applicable for string passphrases. Pass a public or private CryptoKey or key container ({ recipientPublicKey, recipientPrivateKey }) instead.'
		)
	}

	/** Static options-object constructor for `CECDHEncryptionProvider`. */
	static create(
		options: IBaseEncryptionProviderOptions & Pick<IEncryptionOperationOptions, 'publicKey' | 'privateKey' | 'recipientPublicKey' | 'recipientPrivateKey' | 'curve'> = {}
	): CECDHEncryptionProvider {
		return new CECDHEncryptionProvider(options)
	}

	constructor(
		recipientPublicKeyOrPair?: CryptoKey | IKeyPair | (IBaseEncryptionProviderOptions & Pick<IEncryptionOperationOptions, 'publicKey' | 'privateKey' | 'recipientPublicKey' | 'recipientPrivateKey' | 'curve'>),
		recipientPrivateKey?: CryptoKey,
		curve: TECDHCurve = 'P-256'
	) {
		const isOptsObj = Boolean(recipientPublicKeyOrPair && typeof recipientPublicKeyOrPair === 'object' && !('algorithm' in recipientPublicKeyOrPair))
		super(undefined, isOptsObj ? (recipientPublicKeyOrPair as IBaseEncryptionProviderOptions) : undefined)
		this.defaultAllowedAlgorithms = [
			'ECDH-P-256+AES-GCM-256',
			'ECDH-P-384+AES-GCM-256',
			'ECDH-P-521+AES-GCM-256',
			'ECDH'
		]
		if (isOptsObj) {
			const k = recipientPublicKeyOrPair as IBaseEncryptionProviderOptions & Pick<IEncryptionOperationOptions, 'publicKey' | 'privateKey' | 'recipientPublicKey' | 'recipientPrivateKey' | 'curve'>
			if (k.recipientPublicKey) this.setRecipientPublicKey(k.recipientPublicKey)
			if (k.publicKey) this.setRecipientPublicKey(k.publicKey)
			if (k.recipientPrivateKey) this.setRecipientPrivateKey(k.recipientPrivateKey)
			if (k.privateKey) this.setRecipientPrivateKey(k.privateKey)
			this.curve = k.curve || curve || ((k.recipientPublicKey?.algorithm as Partial<EcKeyAlgorithm> | undefined)?.namedCurve as TECDHCurve | undefined) || ((k.publicKey?.algorithm as Partial<EcKeyAlgorithm> | undefined)?.namedCurve as TECDHCurve | undefined) || 'P-256'
		} else {
			if (recipientPublicKeyOrPair) this.setRecipientPublicKey(recipientPublicKeyOrPair as CryptoKey)
			if (recipientPrivateKey) this.setRecipientPrivateKey(recipientPrivateKey)
			this.curve = curve
		}
	}

	setRecipientPublicKey(key: CryptoKey): void {
		assertAsymmetricCryptoKey(key, 'public', 'ECDH', 'CECDHEncryptionProvider', 'recipient public key')
		this.recipientPublicKey = key
	}

	getRecipientPublicKey(): CryptoKey | undefined {
		return this.recipientPublicKey
	}

	setRecipientPrivateKey(key: CryptoKey): void {
		assertAsymmetricCryptoKey(key, 'private', 'ECDH', 'CECDHEncryptionProvider', 'recipient private key')
		this.recipientPrivateKey = key
	}

	getRecipientPrivateKey(): CryptoKey | undefined {
		return this.recipientPrivateKey
	}

	getCurve(): TECDHCurve {
		return this.curve
	}

	override clearKeys(): void {
		super.clearKeys()
		this.recipientPublicKey = undefined
		this.recipientPrivateKey = undefined
	}

	// ── Static Key Pair Utilities ────────────────────────────────────────────

	static async generateKeyPair(curve: TECDHCurve = 'P-256', extractable: boolean = false): Promise<IKeyPair> {
		return await CKeyManager.generateECDHKeyPair(curve, extractable)
	}

	static async exportPublicKey(key: CryptoKey): Promise<JsonWebKey> {
		return await CKeyManager.exportPublicKey(key)
	}

	static async exportPrivateKey(key: CryptoKey): Promise<JsonWebKey> {
		return await CKeyManager.exportPrivateKey(key)
	}

	static async importPublicKey(jwk: JsonWebKey, curve?: TECDHCurve): Promise<CryptoKey> {
		const targetCurve = (curve || jwk.crv || 'P-256') as TECDHCurve
		return await CKeyManager.importPublicKey(jwk, { name: 'ECDH', namedCurve: targetCurve })
	}

	static async importPrivateKey(jwk: JsonWebKey, curve?: TECDHCurve, extractable: boolean = false): Promise<CryptoKey> {
		const targetCurve = (curve || jwk.crv || 'P-256') as TECDHCurve
		return await CKeyManager.importPrivateKey(jwk, { name: 'ECDH', namedCurve: targetCurve }, extractable)
	}

	static async importPublicKeyFromPEM(pem: string, curve: TECDHCurve = 'P-256'): Promise<CryptoKey> {
		return await CKeyManager.importPublicKeyFromPEM(pem, 'ECDH', curve)
	}

	static async importPrivateKeyFromPEM(pem: string, curve: TECDHCurve = 'P-256', extractable: boolean = false): Promise<CryptoKey> {
		return await CKeyManager.importPrivateKeyFromPEM(pem, 'ECDH', curve, 'SHA-256', extractable)
	}

	static async exportPublicKeyToPEM(key: CryptoKey): Promise<string> {
		return await CKeyManager.exportPublicKeyToPEM(key)
	}

	static async exportPrivateKeyToPEM(key: CryptoKey): Promise<string> {
		return await CKeyManager.exportPrivateKeyToPEM(key)
	}

	static override isEncrypted(payload: unknown): boolean {
		if (!payload || typeof payload !== 'object') return false
		const env = payload as Record<string, unknown>
		return env.__encrypted === true && typeof env.ciphertext === 'string' && typeof env.iv === 'string' && !!env.epk && typeof env.epk === 'object'
	}

	override isEncrypted(payload: unknown): boolean {
		return CECDHEncryptionProvider.isEncrypted(payload)
	}

	private async _resolvePublicKeyAndKid(options?: IEncryptionContext): Promise<{ publicKey: CryptoKey; kid?: string; curve: TECDHCurve }> {
		let resolvedCurve: TECDHCurve = this.curve
		const { publicKey, kid } = await resolveAsymmetricPublicKeyAndKid(
			{
				providerLabel: 'CECDHEncryptionProvider',
				algorithmName: 'ECDH',
				keyRoleLabel: 'recipient public key',
				noKeyLabel: 'recipient ECDH public key',
				preferRecipientField: true,
				instanceKeys: this.keys,
				instanceActiveKid: this.activeKid,
				instanceConfiguredKid: this._configuredKid,
				instancePublicKey: this.recipientPublicKey,
				securityDefaults: this._getAsymmetricSecurityDefaults()
			},
			options,
			(pub) => {
				resolvedCurve = (options?.curve as TECDHCurve) || ((pub.algorithm as Partial<EcKeyAlgorithm> | undefined)?.namedCurve as TECDHCurve | undefined) || this.curve
				if (!CURVE_BIT_LENGTH[resolvedCurve]) {
					throw new Error(`[CECDHEncryptionProvider] Unsupported curve: '${resolvedCurve}'. Supported curves are P-256, P-384, P-521.`)
				}
			}
		)
		return { publicKey, kid, curve: resolvedCurve }
	}

	private async _resolvePrivateKeyForDecrypt(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<CryptoKey> {
		return resolveAsymmetricPrivateKeyForDecrypt(
			{
				providerLabel: 'CECDHEncryptionProvider',
				algorithmName: 'ECDH',
				keyRoleLabel: 'recipient private key',
				noKeyLabel: 'recipient ECDH private key',
				preferRecipientField: true,
				instanceKeys: this.keys,
				instanceActiveKid: this.activeKid,
				instanceConfiguredKid: this._configuredKid,
				instancePrivateKey: this.recipientPrivateKey
			},
			payload,
			options
		)
	}

	protected override _assertSupportedEnvelopeAlgorithm(alg?: string): void {
		if (alg && !alg.startsWith('ECDH')) {
			throw new Error(`[CECDHEncryptionProvider] Unsupported or mismatched algorithm: expected 'ECDH', got '${alg}'`)
		}
	}

	private async _createEphemeralEcdhKeyMaterial(options?: IEncryptionContext): Promise<IEcdhKeyMaterial> {
		const { publicKey: targetPubKey, kid, curve } = await this._resolvePublicKeyAndKid(options)
		const subtle = getSubtleCrypto()

		// 1. Generate ephemeral ECDH keypair
		const ephemeralPair = (await subtle.generateKey(
			{ name: 'ECDH', namedCurve: curve },
			true,
			['deriveKey', 'deriveBits']
		)) as CryptoKeyPair

		// 2. Perform ECDH key agreement to derive shared secret bits
		const sharedSecretBits = await subtle.deriveBits(
			{ name: 'ECDH', public: targetPubKey },
			ephemeralPair.privateKey,
			CURVE_BIT_LENGTH[curve]
		)

		let hkdfBaseKey: CryptoKey
		try {
			hkdfBaseKey = await subtle.importKey(
				'raw',
				sharedSecretBits,
				'HKDF',
				false,
				['deriveKey']
			)
		} finally {
			new Uint8Array(sharedSecretBits).fill(0)
		}

		const saltBytes = CKeyManager.randomBytes(16)
		const dataKey = await subtle.deriveKey(
			{
				name: 'HKDF',
				salt: saltBytes as BufferSource,
				info: resolveInfoBytes(options?.info, 'katlux-ecdh-aes-gcm') as BufferSource,
				hash: 'SHA-256'
			},
			hkdfBaseKey,
			{ name: 'AES-GCM', length: 256 },
			false,
			['encrypt', 'decrypt']
		)

		const epkJwk = await subtle.exportKey('jwk', ephemeralPair.publicKey)
		return {
			dataKey,
			epkJwk,
			saltBase64: CKeyManager.toBase64(saltBytes),
			alg: `ECDH-${curve}+AES-GCM-256`,
			kid,
			publicKey: targetPubKey
		}
	}

	protected override async _resolveEncryptRecipientFingerprint(keyMaterial: IEcdhKeyMaterial): Promise<string | undefined> {
		if (!keyMaterial?.publicKey) return undefined
		if (!keyMaterial.recipientFingerprint) {
			keyMaterial.recipientFingerprint = await CKeyManager.getKeyFingerprint(keyMaterial.publicKey)
		}
		return keyMaterial.recipientFingerprint
	}

	protected override async _resolveDecryptRecipientFingerprint(
		payload: IEncryptedPayload,
		options?: IEncryptionContext
	): Promise<string | undefined> {
		return resolveAsymmetricRecipientFingerprintForDecrypt(
			{
				providerLabel: 'CECDHEncryptionProvider',
				algorithmName: 'ECDH',
				keyRoleLabel: 'recipient public key',
				noKeyLabel: 'recipient ECDH public key',
				preferRecipientField: true,
				instanceKeys: this.keys,
				instanceActiveKid: this.activeKid,
				instanceConfiguredKid: this._configuredKid,
				instancePublicKey: this.recipientPublicKey,
				instancePrivateKey: this.recipientPrivateKey
			},
			payload,
			options
		)
	}

	protected override async _beginEncryptRecordSession(options?: IEncryptionContext): Promise<IEcdhKeyMaterial> {
		return this._createEphemeralEcdhKeyMaterial(options)
	}

	protected override async _resolveEncryptKeyMaterial(
		options?: IEncryptionContext,
		session?: IEncryptRecordSession
	): Promise<IEcdhKeyMaterial> {
		if (session) return session as IEcdhKeyMaterial
		return this._createEphemeralEcdhKeyMaterial(options)
	}

	protected override async _sealPayload(
		plaintextBytes: Uint8Array,
		keyMaterial: IEcdhKeyMaterial,
		aadBytes: Uint8Array | undefined,
		options?: IEncryptionContext
	): Promise<IEncryptedPayload> {
		const subtle = getSubtleCrypto()
		const iv = CKeyManager.randomBytes(12)
		const encryptParams: AesGcmParams = {
			name: 'AES-GCM',
			iv: iv as BufferSource
		}
		if (aadBytes) {
			encryptParams.additionalData = aadBytes as BufferSource
		}

		const ciphertextBuffer = await subtle.encrypt(
			encryptParams,
			keyMaterial.dataKey,
			plaintextBytes as BufferSource
		)

		const aadScheme = resolveAadScheme(options, aadBytes)
		return {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			epk: keyMaterial.epkJwk,
			salt: keyMaterial.saltBase64,
			alg: keyMaterial.alg,
			...(keyMaterial.kid ? { kid: keyMaterial.kid } : {}),
			...(aadBytes ? { aad: true, ...(aadScheme ? { aadScheme } : {}) } : {})
		}
	}

	protected override _beginDecryptBatchSession(): IEcdhDecryptBatchSession {
		const keyCache = new Map<string, Promise<CryptoKey>>()
		return {
			keyCache,
			dispose: () => {
				keyCache.clear()
			}
		}
	}

	private async _deriveDecryptionKeyWithPrivKey(
		payload: IEncryptedPayload,
		targetPrivKey: CryptoKey,
		options?: IEncryptionContext
	): Promise<CryptoKey> {
		const subtle = getSubtleCrypto()
		const epkJwk: JsonWebKey = payload.epk!
		const curve = (epkJwk.crv as TECDHCurve) || this.curve
		if (!CURVE_BIT_LENGTH[curve]) {
			throw new Error(`[CECDHEncryptionProvider] Unsupported envelope curve: '${curve}'. Supported curves are P-256, P-384, P-521.`)
		}
		const ephemeralPublicKey = await subtle.importKey(
			'jwk',
			epkJwk,
			{ name: 'ECDH', namedCurve: curve },
			false,
			[]
		)

		const sharedSecretBits = await subtle.deriveBits(
			{ name: 'ECDH', public: ephemeralPublicKey },
			targetPrivKey,
			CURVE_BIT_LENGTH[curve]
		)

		let hkdfBaseKey: CryptoKey
		try {
			hkdfBaseKey = await subtle.importKey(
				'raw',
				sharedSecretBits,
				'HKDF',
				false,
				['deriveKey']
			)
		} finally {
			new Uint8Array(sharedSecretBits).fill(0)
		}

		const saltBytes = payload.salt ? CKeyManager.fromBase64(payload.salt) : new Uint8Array(16)
		return await subtle.deriveKey(
			{
				name: 'HKDF',
				salt: saltBytes as BufferSource,
				info: resolveInfoBytes(options?.info, 'katlux-ecdh-aes-gcm') as BufferSource,
				hash: 'SHA-256'
			},
			hkdfBaseKey,
			{ name: 'AES-GCM', length: 256 },
			false,
			['decrypt']
		)
	}

	protected override async _resolveDecryptKeyMaterial(
		payload: IEncryptedPayload,
		options?: IEncryptionContext,
		session?: IDecryptBatchSession
	): Promise<CryptoKey> {
		if (!payload.epk || typeof payload.epk !== 'object') {
			throw new Error('[CECDHEncryptionProvider] Decryption rejected: missing or invalid epk in envelope')
		}
		decodeAndValidateAesGcmIv(payload.iv, 'CECDHEncryptionProvider')
		const targetPrivKey = await this._resolvePrivateKeyForDecrypt(payload, options)
		const ecdhSession = session as IEcdhDecryptBatchSession | undefined
		if (ecdhSession?.keyCache) {
			const epk = payload.epk
			const infoKey = typeof options?.info === 'string' ? options.info : (options?.info ? CKeyManager.toBase64(options.info) : '')
			const cacheKey = `${payload.kid || ''}:${getSafeKeyIdentifier(targetPrivKey)}:${epk.crv || ''}:${epk.x || ''}:${epk.y || ''}:${payload.salt || ''}:${infoKey}`
			let cached = ecdhSession.keyCache.get(cacheKey)
			if (!cached) {
				cached = this._deriveDecryptionKeyWithPrivKey(payload, targetPrivKey, options).catch(err => {
					ecdhSession.keyCache.delete(cacheKey)
					throw err
				})
				ecdhSession.keyCache.set(cacheKey, cached)
			}
			return await cached
		}
		return await this._deriveDecryptionKeyWithPrivKey(payload, targetPrivKey, options)
	}

	protected override async _unsealPayload(
		payload: IEncryptedPayload,
		dataKey: CryptoKey,
		aadBytes: Uint8Array | undefined
	): Promise<ArrayBuffer> {
		const subtle = getSubtleCrypto()
		const iv = decodeAndValidateAesGcmIv(payload.iv, 'CECDHEncryptionProvider')
		const ciphertextBytes = combineCiphertextAndTag(payload.ciphertext, payload.tag, 16, 'CECDHEncryptionProvider')
		const decryptParams: AesGcmParams = {
			name: 'AES-GCM',
			iv: iv as BufferSource
		}
		if (aadBytes) {
			decryptParams.additionalData = aadBytes as BufferSource
		}
		return await subtle.decrypt(
			decryptParams,
			dataKey,
			ciphertextBytes as BufferSource
		)
	}
}
