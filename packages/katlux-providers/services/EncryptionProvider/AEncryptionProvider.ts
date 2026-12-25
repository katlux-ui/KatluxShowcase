import type {
	IEncryptionProvider,
	IEncryptedPayload,
	IEncryptionContext,
	IFieldEncryptionContext,
	IBaseEncryptionProviderOptions,
	ICbcKeyPair,
	TCbcKeyProvider,
	IKeyPair,
	IKeyPinningStore,
	IVerifyAndPinOptions,
	TKeyProvider,
	TRawKey,
	IBlindIndexOptions,
	INormalizeUrlOptions,
	TEncryptionAlgorithm
} from './types'
import {
	safeSetProperty,
	isAuthOrDecryptionError,
	areKeysIdentical,
	attachSaltDerivationBudget,
	assertValidKeyMaterial,
	isBinaryKeyMaterial,
	isCryptoKeyLike,
	resolveValidatedRawKey,
	assertKdfStrategyAllowed,
	lookupKeyringEntry,
	getKeyringKids
} from './cryptoUtils'
import { CKeyManager } from './CKeyManager'
import {
	aadToBytes,
	bindFieldAad,
	buildFieldAadFallbackOptions,
	clonePreservingProto,
	handleDecryptError,
	isRawKeyOrCryptoKey,
	normalizeDecryptError,
	normalizeUrl as normalizeAadUrl,
	parseDecryptedJsonSafely,
	prepareRecordForDecrypt,
	resolveDecryptionAadOrThrow,
	resolveEffectiveAad,
	resolveRecordKeysToEncrypt,
	hasArrayUnencryptedField,
	serializePlaintextToBytes,
	signAsymmetricEnvelope,
	validateEnvelopeMetadata,
	verifyAsymmetricEnvelopeSignature,
	buildSingleFieldContextOptions,
	type IAsymmetricSecurityDefaults
} from './encryptionHelpers'

export interface IEncryptRecordSession {
	dispose?(): void
}

type TObjectPrototypeKeys =
	| 'constructor'
	| 'toString'
	| 'toLocaleString'
	| 'valueOf'
	| 'hasOwnProperty'
	| 'isPrototypeOf'
	| 'propertyIsEnumerable'

export type TEncryptedRecord<
	T extends Record<string, unknown>,
	K extends string = string,
	E extends IEncryptedPayload = IEncryptedPayload
> = {
	[P in keyof T]: P extends K ? E : T[P]
} & {
	[P in Exclude<K, keyof T | TObjectPrototypeKeys>]?: E
}

export type TDecryptedRecord<T extends Record<string, unknown>> = T & {
	__decryptErrors?: Record<string, Error>
}

export type TDefaultDecryptedValue = Record<string, unknown> & Record<number, Record<string, unknown>>

export interface IDecryptBatchSession {
	dispose?(): void
}

interface IWarmableEncryptionContext extends IEncryptionContext {
	_warmed?: boolean
}

const BLIND_INDEX_OPTION_KEYS = new Set([
	'field',
	'type',
	'locale',
	'asciiFold',
	'kdfIterations',
	'kid',
	'version',
	'versionTag',
	'normalizer',
	'normalizerId',
	'framing'
])

/**
 * Foundational abstract base class for all Katlux encryption provider implementations.
 * Provides key storage, lifecycle management, reusable value-level traversal,
 * and enforces the isomorphic IEncryptionProvider contract.
 */
export abstract class AEncryptionProvider<
	TEncryptKey = unknown,
	TDecryptKey = unknown,
	TEnvelope extends IEncryptedPayload = IEncryptedPayload & { iv: string },
	TRecordExtra = unknown
> implements IEncryptionProvider {
	protected defaultKey?: TCbcKeyProvider | IKeyPair
	protected _hmacKey?: TKeyProvider
	protected keys?: Record<string, TKeyProvider | IKeyPair>
	protected activeKid?: string
	protected allowedKids?: string[]
	protected allowedAlgorithms?: TEncryptionAlgorithm[]
	protected defaultAllowedAlgorithms: TEncryptionAlgorithm[] = ['AES-GCM']
	protected allowInsecureKdf?: boolean
	protected allowUnboundAadFallback?: boolean
	protected kdfIterations?: number
	protected maxAllowedIterations?: number
	protected maxSaltDerivations?: number
	protected pinningStore?: IKeyPinningStore
	protected pinEntityId?: string
	protected senderPinEntityId?: string
	protected pinningOptions?: Partial<Omit<IVerifyAndPinOptions, 'store'>> & { store?: IKeyPinningStore }
	protected senderSigningPrivateKey?: CryptoKey
	protected senderVerifyPublicKey?: CryptoKey
	protected requireSenderSignature?: boolean
	protected recipientId?: string
	protected signatureTtlMs?: number
	protected maxSignatureAgeMs?: number
	protected signatureClockSkewMs?: number
	protected signatureNow?: number
	protected _configuredKid?: string
	protected _usesAsymmetricEnvelopeSignature = false

	protected _allowsCbcKeyPair(): boolean {
		return false
	}

	protected _allowsAsymmetricKeyPair(): boolean {
		return false
	}

	private _validateKeyring(keys: unknown): void {
		if (!keys || typeof keys !== 'object' || Array.isArray(keys)) {
			throw new Error(
				`[${this.constructor.name}] ERR_INVALID_KEY_TYPE: Expected keys keyring to be a record or Map of key entries.`
			)
		}
		const kids = getKeyringKids(keys as Record<string, unknown> | Map<string, unknown>)
		for (const kid of kids) {
			const entry = lookupKeyringEntry(keys as Record<string, unknown> | Map<string, unknown>, kid)
			assertValidKeyMaterial(entry, {
				context: this.constructor.name,
				allowFunction: true,
				allowCryptoKey: true,
				allowCbcKeyPair: this._allowsCbcKeyPair(),
				allowAsymmetricKeyPair: this._allowsAsymmetricKeyPair(),
				allowEmpty: true,
				paramName: `keys['${kid}']`
			})
		}
	}

	private _validateHmacKey(key: unknown): void {
		assertValidKeyMaterial(key, {
			context: this.constructor.name,
			allowFunction: true,
			allowCryptoKey: true,
			allowCbcKeyPair: false,
			allowAsymmetricKeyPair: false,
			allowEmpty: true,
			paramName: 'hmacKey'
		})
	}

	private _isBlindIndexOptions(value: unknown): value is IBlindIndexOptions {
		if (
			!value ||
			typeof value !== 'object' ||
			Array.isArray(value) ||
			isBinaryKeyMaterial(value) ||
			isCryptoKeyLike(value)
		) {
			return false
		}
		const proto = Object.getPrototypeOf(value)
		if (proto !== null && proto !== Object.prototype) return false
		const ownKeys = Object.keys(value as Record<string, unknown>)
		if (ownKeys.length === 0) return false
		return ownKeys.every(k => BLIND_INDEX_OPTION_KEYS.has(k))
	}

	constructor(
		key?: TCbcKeyProvider | IKeyPair,
		options?: IBaseEncryptionProviderOptions
	) {
		if (key !== undefined) {
			assertValidKeyMaterial(key, {
				context: this.constructor.name,
				allowFunction: true,
				allowCryptoKey: true,
				allowCbcKeyPair: this._allowsCbcKeyPair(),
				allowEmpty: true
			})
			this.defaultKey = key
		}
		if (options?.kid || options?.keyId) this._configuredKid = options.kid || options.keyId
		if (options?.keys !== undefined) {
			this._validateKeyring(options.keys)
			this.keys = options.keys
		}
		if (options?.activeKid) this.activeKid = options.activeKid
		if (options?.allowedKids) this.allowedKids = options.allowedKids
		if (options?.allowedAlgorithms) this.allowedAlgorithms = options.allowedAlgorithms
		if (options?.hmacKey !== undefined) {
			this._validateHmacKey(options.hmacKey)
			if (options.hmacKey) {
				const activeDataKey = lookupKeyringEntry(this.keys, this.activeKid) ?? this.defaultKey
				if (activeDataKey && areKeysIdentical(activeDataKey, options.hmacKey)) {
					throw new Error('[AEncryptionProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
				}
				this._hmacKey = options.hmacKey
			}
		}
		if (options?.allowInsecureKdf !== undefined) this.allowInsecureKdf = options.allowInsecureKdf
		if (options?.allowUnboundAadFallback !== undefined) this.allowUnboundAadFallback = options.allowUnboundAadFallback
		if (options?.kdfIterations !== undefined) this.kdfIterations = options.kdfIterations
		if (options?.maxAllowedIterations !== undefined) this.maxAllowedIterations = options.maxAllowedIterations
		if (options?.maxSaltDerivations !== undefined) this.maxSaltDerivations = options.maxSaltDerivations
		if (options?.pinningStore !== undefined) this.pinningStore = options.pinningStore
		if (options?.pinEntityId !== undefined) this.pinEntityId = options.pinEntityId
		if (options?.senderPinEntityId !== undefined) this.senderPinEntityId = options.senderPinEntityId
		if (options?.pinningOptions !== undefined) this.pinningOptions = options.pinningOptions
		if (options?.senderSigningPrivateKey !== undefined) this.senderSigningPrivateKey = options.senderSigningPrivateKey
		if (options?.senderVerifyPublicKey !== undefined) this.senderVerifyPublicKey = options.senderVerifyPublicKey
		if (options?.requireSenderSignature !== undefined) this.requireSenderSignature = options.requireSenderSignature
		if (options?.recipientId !== undefined) this.recipientId = options.recipientId
		if (options?.signatureTtlMs !== undefined) this.signatureTtlMs = options.signatureTtlMs
		if (options?.maxSignatureAgeMs !== undefined) this.maxSignatureAgeMs = options.maxSignatureAgeMs
		if (options?.signatureClockSkewMs !== undefined) this.signatureClockSkewMs = options.signatureClockSkewMs
		if (options?.signatureNow !== undefined) this.signatureNow = options.signatureNow
	}

	protected _getAsymmetricSecurityDefaults(): IAsymmetricSecurityDefaults {
		return {
			pinningStore: this.pinningStore,
			pinEntityId: this.pinEntityId,
			senderPinEntityId: this.senderPinEntityId,
			pinningOptions: this.pinningOptions,
			senderSigningPrivateKey: this.senderSigningPrivateKey,
			senderVerifyPublicKey: this.senderVerifyPublicKey,
			requireSenderSignature: this.requireSenderSignature,
			recipientId: this.recipientId,
			signatureTtlMs: this.signatureTtlMs,
			maxSignatureAgeMs: this.maxSignatureAgeMs,
			signatureClockSkewMs: this.signatureClockSkewMs,
			signatureNow: this.signatureNow
		}
	}

	/**
	 * Enforces the symmetric KDF strategy allow-list (`pbkdf2`, `hkdf`, `none`)
	 * and disallows `kdf: 'none'` for encryption or without `allowInsecureKdf: true` on decrypt.
	 */
	protected _assertKdfAllowed(kdf: string, isEncrypt: boolean, options?: IEncryptionContext): void {
		assertKdfStrategyAllowed(kdf, {
			context: this.constructor.name,
			isEncrypt,
			allowInsecureKdf: Boolean(options?.allowInsecureKdf ?? this.allowInsecureKdf)
		})
	}

	setDefaultKey(key: TCbcKeyProvider | IKeyPair): void {
		if (key !== undefined && key !== null) {
			assertValidKeyMaterial(key, {
				context: this.constructor.name,
				allowFunction: true,
				allowCryptoKey: true,
				allowCbcKeyPair: this._allowsCbcKeyPair(),
				allowEmpty: true
			})
		}
		if (key && this._hmacKey && areKeysIdentical(key, this._hmacKey)) {
			throw new Error('[AEncryptionProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
		}
		this.defaultKey = key || undefined
	}

	getDefaultKey(): TCbcKeyProvider | IKeyPair | undefined {
		return this.defaultKey
	}

	setKeyring(keys: Record<string, TKeyProvider | IKeyPair>, activeKid?: string): void {
		this._validateKeyring(keys)
		this.keys = keys
		if (activeKid !== undefined) this.activeKid = activeKid
	}

	getKeyring(): Record<string, TKeyProvider | IKeyPair> | undefined {
		return this.keys
	}

	setActiveKid(kid: string): void {
		this.activeKid = kid
	}

	getActiveKid(): string | undefined {
		return this.activeKid
	}

	setHmacKey(key: TKeyProvider): void {
		if (key !== undefined && key !== null) {
			this._validateHmacKey(key)
		}
		const activeDataKey = lookupKeyringEntry(this.keys, this.activeKid) ?? this.defaultKey
		if (key && activeDataKey && areKeysIdentical(activeDataKey, key)) {
			throw new Error('[AEncryptionProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
		}
		if (this._hmacKey && this._hmacKey !== key) {
			CKeyManager.clearBlindIndexKeyCache()
		}
		this._hmacKey = key || undefined
	}

	getHmacKey(): TKeyProvider | undefined {
		return this._hmacKey
	}

	async computeBlindIndex(
		value: unknown,
		hmacKeyOrOptions?: CryptoKey | TKeyProvider | IBlindIndexOptions,
		options?: IBlindIndexOptions
	): Promise<string> {
		if (value === null || value === undefined) return ''

		let actualHmacKey: CryptoKey | TKeyProvider | undefined
		let actualOptions: IBlindIndexOptions | undefined
		let hasExplicitHmacKey = false

		if (options === undefined && this._isBlindIndexOptions(hmacKeyOrOptions)) {
			actualOptions = hmacKeyOrOptions
		} else {
			if (hmacKeyOrOptions !== undefined && hmacKeyOrOptions !== null) {
				hasExplicitHmacKey = true
				assertValidKeyMaterial(hmacKeyOrOptions, {
					context: this.constructor.name,
					allowFunction: true,
					allowCryptoKey: true,
					allowCbcKeyPair: false,
					allowAsymmetricKeyPair: false,
					allowEmpty: false,
					emptyMessage: '[AEncryptionProvider] ERR_BIDX_MISSING_HMAC_KEY: computeBlindIndex requires a dedicated HMAC key. Configure hmacKey or pass a key directly.',
					paramName: 'hmacKey'
				})
				actualHmacKey = hmacKeyOrOptions as CryptoKey | TKeyProvider
			}
			actualOptions = options
		}

		const keyMaterial = hasExplicitHmacKey ? actualHmacKey : this._hmacKey
		if (!keyMaterial) {
			throw new Error('[AEncryptionProvider] ERR_BIDX_MISSING_HMAC_KEY: computeBlindIndex requires a dedicated HMAC key. Configure hmacKey or pass a key directly.')
		}

		const activeDataKey = lookupKeyringEntry(this.keys, this.activeKid) ?? this.defaultKey
		if (activeDataKey && areKeysIdentical(activeDataKey, keyMaterial)) {
			throw new Error('[AEncryptionProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
		}

		const effectiveIterations = actualOptions?.kdfIterations ?? this.kdfIterations
		const importedHmacKey = await CKeyManager.deriveBlindIndexHmacKey(keyMaterial, {
			...(effectiveIterations !== undefined ? { kdfIterations: effectiveIterations } : {}),
			...(this.maxAllowedIterations !== undefined ? { maxAllowedIterations: this.maxAllowedIterations } : {})
		})
		return CKeyManager.computeBlindIndex(value, importedHmacKey, actualOptions)
	}

	async warmupKey(_options?: IEncryptionContext): Promise<void> {
		// Default: no-op. Override in providers that maintain a key cache.
	}

	protected async resolveRawKey(keyProvider?: TCbcKeyProvider | IKeyPair): Promise<TRawKey> {
		const target = keyProvider ?? lookupKeyringEntry(this.keys, this.activeKid) ?? this.defaultKey
		if (target === undefined || target === null) {
			throw new Error(
				`[${this.constructor.name}] No encryption key or keyProvider was supplied. Key cannot be empty or undefined. ` +
				`A valid key must be supplied from your authentication or secret management system.`
			)
		}
		const rawKey = await resolveValidatedRawKey(target, {
			context: this.constructor.name,
			allowCryptoKey: true,
			allowCbcKeyPair: this._allowsCbcKeyPair(),
			resolvedEmptyMessage: `[${this.constructor.name}] No encryption key or keyProvider was supplied. Key provider resolved to empty or undefined key.`
		})
		return rawKey as TRawKey
	}

	static isEncrypted(payload: unknown): boolean {
		if (!payload || typeof payload !== 'object') return false
		const env = payload as Record<string, unknown>
		return env.__encrypted === true && typeof env.ciphertext === 'string' && typeof env.iv === 'string'
	}

	isEncrypted(payload: unknown): boolean {
		return AEncryptionProvider.isEncrypted(payload)
	}

	clearKeys(): void {
		this.defaultKey = undefined
		this._hmacKey = undefined
		this.keys = undefined
		this.activeKid = undefined
		this.allowedKids = undefined
		this.senderSigningPrivateKey = undefined
		this.senderVerifyPublicKey = undefined
		CKeyManager.clearBlindIndexKeyCache()
	}

	dispose(): void {
		this.clearKeys()
	}

	[Symbol.dispose](): void {
		this.dispose()
	}

	async [Symbol.asyncDispose](): Promise<void> {
		this.dispose()
	}

	static normalizeUrl(rawUrl?: string, options?: INormalizeUrlOptions): string {
		return normalizeAadUrl(rawUrl, options)
	}

	protected _normalizeUrl(rawUrl?: string, options?: INormalizeUrlOptions): string {
		return normalizeAadUrl(rawUrl, options)
	}

	protected _resolveEffectiveAad(options?: IEncryptionContext, _isDecrypt = false): string | Uint8Array | ArrayBuffer | undefined {
		return resolveEffectiveAad(options)
	}

	protected _bindFieldAad(data: unknown, field: string, options?: IEncryptionContext): IEncryptionContext {
		return bindFieldAad(data, field, options)
	}

	protected _validateEnvelopeMetadata(payload: unknown, options?: IEncryptionContext): Error | undefined {
		const activeKey = this._resolveDecryptionKeyForEnvelope(payload, options) ?? this._getActiveDecryptionKey()
		return validateEnvelopeMetadata(payload, options, {
			defaultAllowedAlgorithms: this.defaultAllowedAlgorithms,
			allowedAlgorithms: this.allowedAlgorithms,
			keys: this.keys,
			allowedKids: this.allowedKids,
			maxAllowedIterations: this.maxAllowedIterations,
			allowInsecureKdf: this.allowInsecureKdf,
			allowUnboundAadFallback: this.allowUnboundAadFallback,
			activeDecryptionKey: activeKey
		})
	}

	protected _isRawKeyOrCryptoKey(key: unknown): boolean {
		return isRawKeyOrCryptoKey(key)
	}

	protected _resolveStrictViolationKeys(
		record: Record<string, unknown>,
		targetKeys: string[],
		options?: IEncryptionContext
	): string[] {
		if (!options?.strict) return []
		const unencryptedWhitelist = new Set(options.unencryptedFields || [])
		return targetKeys.filter(key =>
			key !== '__decryptErrors' &&
			key !== '__encrypted' &&
			record[key] !== undefined &&
			record[key] !== null &&
			!this.isEncrypted(record[key]) &&
			!unencryptedWhitelist.has(key)
		)
	}

	protected _resolveOutboundKeyringOptions(options?: IEncryptionContext): IEncryptionContext {
		const effectiveKeys = options?.keys || this.keys
		const effectiveActiveKid = options?.activeKid || (options?.kid ? options.kid : this.activeKid)
		const hasExplicitKey = options?.key !== undefined && options?.key !== null
		let effectiveKey = options?.key
		let effectiveKid = options?.kid || effectiveActiveKid

		if (effectiveKeys && effectiveActiveKid) {
			const activeKeyEntry = lookupKeyringEntry(effectiveKeys, effectiveActiveKid)
			if (activeKeyEntry !== undefined) {
				effectiveKey = options?.key ?? activeKeyEntry
				effectiveKid = effectiveActiveKid
			} else if (!hasExplicitKey && !options?.publicKey && !options?.recipientPublicKey) {
				throw new Error(`[${this.constructor.name}] Active kid '${effectiveActiveKid}' not found in keyring keys.`)
			}
		} else if (effectiveKeys && !hasExplicitKey) {
			const kids = getKeyringKids(effectiveKeys)
			if (kids.length > 0) {
				effectiveKid = kids[0]
				effectiveKey = lookupKeyringEntry(effectiveKeys, kids[0])
			}
		}

		if (effectiveKeys || effectiveActiveKid || effectiveKey !== options?.key || effectiveKid !== options?.kid) {
			return {
				...options,
				...(effectiveKeys ? { keys: effectiveKeys } : {}),
				...(effectiveActiveKid ? { activeKid: effectiveActiveKid } : {}),
				...(effectiveKey !== undefined ? { key: effectiveKey } : {}),
				...(effectiveKid !== undefined ? { kid: effectiveKid } : {})
			}
		}

		return options || {}
	}

	protected _getActiveDecryptionKey(): TKeyProvider | IKeyPair | undefined {
		return undefined
	}

	protected _getDefaultFallbackKey(): TKeyProvider | IKeyPair | undefined {
		return undefined
	}

	protected _resolveDecryptionKeyForEnvelope(
		payload: unknown,
		options?: IEncryptionContext
	): TCbcKeyProvider | IKeyPair | undefined {
		const effectiveKeys = options?.keys || this.keys
		const effectiveActiveKid = options?.activeKid || this.activeKid
		const envKid = (payload && typeof payload === 'object') ? (payload as { kid?: unknown }).kid : undefined

		if (typeof envKid === 'string' && envKid && effectiveKeys) {
			const matchedKey = lookupKeyringEntry(effectiveKeys, envKid)
			if (matchedKey !== undefined) {
				return matchedKey
			}
			const effectiveAllowedKids = options?.allowedKids || this.allowedKids
			if (!effectiveAllowedKids?.includes(envKid)) {
				return undefined
			}
		}
		if (effectiveKeys && effectiveActiveKid) {
			const activeKey = lookupKeyringEntry(effectiveKeys, effectiveActiveKid)
			if (activeKey !== undefined) {
				return activeKey
			}
		}
		return options?.key ?? this._getDefaultFallbackKey() ?? this.defaultKey
	}

	protected _handleDecryptError(
		err: Error,
		record: unknown,
		field: string,
		value: unknown,
		index: number | undefined,
		options?: IEncryptionContext
	): unknown {
		return handleDecryptError(err, record, field, value, index, options)
	}

	protected abstract _assertSupportedEnvelopeAlgorithm(alg?: string): void
	protected _validateEnvelopeIv(_iv: string): void {}
	protected abstract _resolveEncryptKeyMaterial(options?: IEncryptionContext, session?: IEncryptRecordSession): Promise<TEncryptKey>
	protected abstract _sealPayload(
		plaintextBytes: Uint8Array,
		keyMaterial: TEncryptKey,
		aadBytes: Uint8Array | undefined,
		options?: IEncryptionContext
	): Promise<IEncryptedPayload>
	protected abstract _resolveDecryptKeyMaterial(
		payload: IEncryptedPayload,
		options?: IEncryptionContext,
		session?: IDecryptBatchSession
	): Promise<TDecryptKey>
	protected abstract _unsealPayload(
		payload: IEncryptedPayload,
		keyMaterial: TDecryptKey,
		aadBytes: Uint8Array | undefined,
		options?: IEncryptionContext
	): Promise<ArrayBuffer | Uint8Array>

	protected _releaseEncryptKeyMaterial(_keyMaterial: TEncryptKey, _session?: IEncryptRecordSession): void {}
	protected _releaseDecryptKeyMaterial(_keyMaterial: TDecryptKey, _session?: IDecryptBatchSession): void {}

	protected async _beginEncryptRecordSession(_options?: IEncryptionContext): Promise<IEncryptRecordSession | undefined> {
		return undefined
	}

	protected _beginDecryptBatchSession(_options?: IEncryptionContext): IDecryptBatchSession | undefined {
		return undefined
	}

	protected _prepareFieldDecryptContext(
		_item: Record<string, unknown>,
		_field: string,
		payload: IEncryptedPayload,
		options?: IEncryptionContext
	): { payload: IEncryptedPayload; options?: IEncryptionContext } {
		return { payload, options }
	}

	protected _finalizeDecryptedRecord(
		_item: Record<string, unknown>,
		_result: Record<string, unknown>,
		_options?: IEncryptionContext
	): void {}

	protected async _resolveEncryptRecipientFingerprint(_keyMaterial: TEncryptKey): Promise<string | undefined> {
		return undefined
	}

	protected async _resolveDecryptRecipientFingerprint(
		_payload: IEncryptedPayload,
		_options?: IEncryptionContext
	): Promise<string | undefined> {
		return undefined
	}

	private async _encryptValueWithSession(
		value: unknown,
		options?: IEncryptionContext,
		session?: IEncryptRecordSession
	): Promise<IEncryptedPayload> {
		const resolvedOptions = this._resolveOutboundKeyringOptions(options)
		const keyMaterial = await this._resolveEncryptKeyMaterial(resolvedOptions, session)
		try {
			const plaintextBytes = serializePlaintextToBytes(value)
			const aadBytes = aadToBytes(this._resolveEffectiveAad(resolvedOptions, false))
			const envelope = await this._sealPayload(plaintextBytes, keyMaterial, aadBytes, resolvedOptions)
			if (this._usesAsymmetricEnvelopeSignature) {
				const defaults = this._getAsymmetricSecurityDefaults()
				const signingKey = resolvedOptions?.senderSigningPrivateKey ?? defaults?.senderSigningPrivateKey
				if (signingKey) {
					const recipient = await this._resolveEncryptRecipientFingerprint(keyMaterial)
					return signAsymmetricEnvelope(envelope, resolvedOptions, defaults, { aadBytes, recipient })
				}
			}
			return envelope
		} finally {
			this._releaseEncryptKeyMaterial(keyMaterial, session)
		}
	}

	private async _decryptEnvelopeWithAadFallback(
		payload: IEncryptedPayload,
		keyMaterial: TDecryptKey,
		options?: IEncryptionContext
	): Promise<unknown> {
		const aad = this._resolveEffectiveAad(options, true)
		const { aadBytes, hasAad, canUseUnboundFallback } = resolveDecryptionAadOrThrow(
			this.constructor.name,
			payload,
			aad,
			options,
			this.allowUnboundAadFallback
		)
		let decryptedBytes: ArrayBuffer | Uint8Array
		try {
			decryptedBytes = await this._unsealPayload(payload, keyMaterial, aadBytes, options)
		} catch (firstErr: unknown) {
			// Backwards-compatible fallback for legacy unbound envelopes when explicitly opted in via allowUnboundAadFallback
			if (!payload.aad && hasAad && canUseUnboundFallback) {
				try {
					decryptedBytes = await this._unsealPayload(payload, keyMaterial, undefined, options)
				} catch {
					throw firstErr
				}
			} else {
				throw firstErr
			}
		}
		return parseDecryptedJsonSafely(decryptedBytes, this.constructor.name)
	}

	private async _decryptValueWithSession(
		payload: IEncryptedPayload,
		options?: IEncryptionContext,
		session?: IDecryptBatchSession,
		getFallbackOptions?: () => IEncryptionContext[]
	): Promise<unknown> {
		options = attachSaltDerivationBudget(options, this.maxSaltDerivations)
		try {
			const metaErr = this._validateEnvelopeMetadata(payload, options)
			if (metaErr) throw metaErr
			this._assertSupportedEnvelopeAlgorithm(payload.alg)
			if (!payload.iv) {
				throw new Error(`[${this.constructor.name}] Decryption rejected: missing IV in envelope`)
			}
			this._validateEnvelopeIv(payload.iv)
			if (this._usesAsymmetricEnvelopeSignature) {
				const defaults = this._getAsymmetricSecurityDefaults()
				const verifyKey = options?.senderVerifyPublicKey ?? defaults?.senderVerifyPublicKey
				const explicitRequire = options?.requireSenderSignature ?? defaults?.requireSenderSignature
				const needsSignatureContext = Boolean(verifyKey) || explicitRequire === true || Boolean(payload.signature)
				if (needsSignatureContext && typeof options?.key === 'function') {
					const originalKeyFn = options.key as () => TRawKey | ICbcKeyPair | Promise<TRawKey | ICbcKeyPair>
					let memoizedKeyPromise: Promise<TRawKey | ICbcKeyPair> | undefined
					options = {
						...options,
						key: () => {
							if (!memoizedKeyPromise) {
								memoizedKeyPromise = Promise.resolve().then(() => originalKeyFn())
							}
							return memoizedKeyPromise
						}
					}
				}
				const verifyAadBytes = needsSignatureContext ? aadToBytes(this._resolveEffectiveAad(options, true)) : undefined
				const recipientFingerprint = needsSignatureContext
					? await this._resolveDecryptRecipientFingerprint(payload, options)
					: undefined
				await verifyAsymmetricEnvelopeSignature(this.constructor.name, payload, options, defaults, {
					aadBytes: verifyAadBytes,
					recipient: recipientFingerprint
				})
			}
			const keyMaterial = await this._resolveDecryptKeyMaterial(payload, options, session)
			try {
				try {
					return await this._decryptEnvelopeWithAadFallback(payload, keyMaterial, options)
				} catch (err: unknown) {
					if (getFallbackOptions && isAuthOrDecryptionError(err)) {
						for (const fallbackOpts of getFallbackOptions()) {
							try {
								return await this._decryptEnvelopeWithAadFallback(payload, keyMaterial, fallbackOpts)
							} catch {
								// continue to next fallback
							}
						}
					}
					throw err
				}
			} finally {
				this._releaseDecryptKeyMaterial(keyMaterial, session)
			}
		} catch (err: unknown) {
			throw normalizeDecryptError(err, this.constructor.name)
		}
	}

	async encryptValue(value: unknown, options?: IEncryptionContext): Promise<IEncryptedPayload> {
		return this._encryptValueWithSession(value, options, undefined)
	}

	async decryptValue(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<unknown> {
		return this._decryptValueWithSession(payload, options, undefined)
	}

	async encryptField(value: unknown, context?: IFieldEncryptionContext): Promise<IEncryptedPayload> {
		if (value === undefined || value === null) return value as unknown as IEncryptedPayload
		if (this.isEncrypted(value)) return value as IEncryptedPayload
		return this.encryptValue(value, buildSingleFieldContextOptions(context))
	}

	async decryptField(envelope: IEncryptedPayload, context?: IFieldEncryptionContext): Promise<unknown> {
		if (!this.isEncrypted(envelope)) return envelope
		const boundOptions = attachSaltDerivationBudget(buildSingleFieldContextOptions(context), this.maxSaltDerivations)
		return this.decryptValue(envelope, boundOptions)
	}

	async encrypt<T extends Record<string, unknown>, K extends string = string>(
		data: T,
		options: IEncryptionContext & { fields: readonly K[] }
	): Promise<TEncryptedRecord<T, K, TEnvelope> & TRecordExtra>
	async encrypt<T extends Record<string, unknown>, K extends string = string>(
		data: T[],
		options: IEncryptionContext & { fields: readonly K[] }
	): Promise<(TEncryptedRecord<T, K, TEnvelope> & TRecordExtra)[]>
	async encrypt<T extends Record<string, unknown>>(
		data: T,
		options: IEncryptionContext & { valueEncryption: true }
	): Promise<{ [P in keyof T]: TEnvelope } & TRecordExtra>
	async encrypt<T extends Record<string, unknown>>(
		data: T[],
		options: IEncryptionContext & { valueEncryption: true }
	): Promise<({ [P in keyof T]: TEnvelope } & TRecordExtra)[]>
	async encrypt(data: unknown, options?: IEncryptionContext): Promise<TEnvelope>
	async encrypt(data: unknown, options?: IEncryptionContext): Promise<unknown> {
		if (data === undefined || data === null) return data
		if (this.isEncrypted(data)) return data

		options = this._resolveOutboundKeyringOptions(options)

		if (options?.valueEncryption === false && (!options.fields || options.fields.length === 0)) {
			return this.encryptValue(data, options)
		}

		if (Array.isArray(data)) {
			if (data.length === 0) return data
			if (options?.fields && options.fields.length > 0) {
				if (!hasArrayUnencryptedField(data, options.fields, v => this.isEncrypted(v))) {
					return data
				}
				await this.warmupKey(options)
				const itemOptions: IWarmableEncryptionContext = { ...options, _warmed: true }
				return Promise.all(data.map(item => this.encrypt(item, itemOptions)))
			}
			if (options?.valueEncryption === true) {
				await this.warmupKey(options)
				const itemOptions: IWarmableEncryptionContext = { ...options, _warmed: true }
				return Promise.all(data.map(item => this.encrypt(item, itemOptions)))
			}
			return this.encryptValue(data, options)
		}

		const keysToEncrypt = resolveRecordKeysToEncrypt(data, options, v => this.isEncrypted(v))
		if (keysToEncrypt !== null) {
			if (keysToEncrypt.length === 0) {
				return options?.valueEncryption === true && (!options.fields || options.fields.length === 0)
					? { ...(data as Record<string, unknown>) }
					: data
			}
			if (!(options as IWarmableEncryptionContext | undefined)?._warmed) await this.warmupKey(options)
			const recordSession = await this._beginEncryptRecordSession(options)
			try {
				const result: Record<string, unknown> = { ...(data as Record<string, unknown>) }
				const entries = await Promise.all(
					keysToEncrypt.map(async key => [
						key,
						recordSession
							? await this._encryptValueWithSession(result[key], this._bindFieldAad(data, key, options), recordSession)
							: await this.encryptValue(result[key], this._bindFieldAad(data, key, options))
					] as const)
				)
				for (const [key, encryptedVal] of entries) {
					safeSetProperty(result, key, encryptedVal)
				}
				return result
			} finally {
				recordSession?.dispose?.()
			}
		}

		return this.encryptValue(data, options)
	}

	private async _decryptRecordFields(
		item: Record<string, unknown>,
		options: IEncryptionContext | undefined,
		rowIndex: number | undefined,
		localMemo?: Map<string, Promise<unknown>>,
		batchSession?: IDecryptBatchSession
	): Promise<unknown> {
		const prepared = prepareRecordForDecrypt(item, options, v => this.isEncrypted(v), this.constructor.name)
		if (prepared.emptyStrictError) {
			return this._handleDecryptError(prepared.emptyStrictError, item, '', item, rowIndex, options)
		}

		const { keysToDecrypt, strictViolationKeys } = prepared
		if (keysToDecrypt.length === 0 && strictViolationKeys.length === 0) {
			return item
		}

		const result = clonePreservingProto(item)
		for (const key of strictViolationKeys) {
			const err = new Error(`[AEncryptionProvider] Strict decryption violation: field '${key}' contains unencrypted plaintext.`)
			safeSetProperty(result, key, this._handleDecryptError(err, result, key, item[key], rowIndex, options))
		}

		await Promise.all(
			keysToDecrypt.map(async key => {
				const rawEnv = item[key] as IEncryptedPayload
				const fieldCtx = this._prepareFieldDecryptContext(item, key, rawEnv, options)
				const env = fieldCtx.payload
				const fieldInputOptions = fieldCtx.options
				const envelopeKey = this._resolveDecryptionKeyForEnvelope(env, fieldInputOptions)
				const baseOptions = envelopeKey !== fieldInputOptions?.key ? { ...fieldInputOptions, key: envelopeKey } : fieldInputOptions
				const boundOptions = this._bindFieldAad(item, key, baseOptions)

				const runFieldDecrypt = () =>
					this._decryptValueWithSession(env, boundOptions, batchSession, () =>
						buildFieldAadFallbackOptions(
							boundOptions,
							baseOptions,
							key,
							options,
							this.allowUnboundAadFallback
						)
					)

				try {
					let decryptedVal: unknown
					if (localMemo) {
						const aadPart = boundOptions.aad ? (typeof boundOptions.aad === 'string' ? boundOptions.aad : '') : ''
						const sigPart = env.signature ? `:${env.signature}:${env.recipient || ''}:${env.signedAt ?? ''}:${env.sigNonce || ''}` : ''
						const memoKey = `${env.ciphertext}:${env.iv || ''}:${aadPart}:${env.kid || ''}${sigPart}`
						if (!localMemo.has(memoKey)) localMemo.set(memoKey, runFieldDecrypt())
						decryptedVal = await localMemo.get(memoKey)!
					} else {
						decryptedVal = await runFieldDecrypt()
					}
					safeSetProperty(result, key, decryptedVal)
				} catch (err: unknown) {
					safeSetProperty(result, key, this._handleDecryptError(err instanceof Error ? err : new Error(String(err)), result, key, rawEnv, rowIndex, boundOptions))
				}
			})
		)

		this._finalizeDecryptedRecord(item, result, options)
		return result
	}

	async decrypt<T extends Record<string, unknown>>(
		payload: T,
		options: IEncryptionContext & { fields: readonly string[] }
	): Promise<TDecryptedRecord<T> & TRecordExtra>
	async decrypt<T extends Record<string, unknown>>(
		payload: T[],
		options: IEncryptionContext & { fields: readonly string[] }
	): Promise<(TDecryptedRecord<T> & TRecordExtra)[]>
	async decrypt<T extends Record<string, unknown>>(payload: T, options?: IEncryptionContext): Promise<TDecryptedRecord<T> & TRecordExtra>
	async decrypt<T extends Record<string, unknown>>(payload: T[], options?: IEncryptionContext): Promise<(TDecryptedRecord<T> & TRecordExtra)[]>
	async decrypt<T = TDefaultDecryptedValue>(payload: unknown, options?: IEncryptionContext): Promise<T>
	async decrypt(payload: unknown, options?: IEncryptionContext): Promise<unknown> {
		if (payload === undefined || payload === null) return payload
		options = attachSaltDerivationBudget(options, this.maxSaltDerivations)

		if (this.isEncrypted(payload)) {
			const envPayload = payload as IEncryptedPayload
			const envelopeKey = this._resolveDecryptionKeyForEnvelope(envPayload, options)
			const envelopeOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
			try {
				return await this.decryptValue(envPayload, envelopeOptions)
			} catch (err: unknown) {
				return this._handleDecryptError(err instanceof Error ? err : new Error(String(err)), envPayload, '', envPayload, undefined, envelopeOptions)
			}
		}

		if (Array.isArray(payload)) {
			if (payload.length === 0) return payload
			const localMemo = new Map<string, Promise<unknown>>()
			const batchSession = this._beginDecryptBatchSession(options)

			const decryptRow = async (item: unknown, rowIndex?: number): Promise<unknown> => {
				if (item === undefined || item === null) return item
				if (this.isEncrypted(item)) {
					const envItem = item as IEncryptedPayload
					const envelopeKey = this._resolveDecryptionKeyForEnvelope(envItem, options)
					const envelopeOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
					const aadPart = options?.aad ? (typeof options.aad === 'string' ? options.aad : '') : ''
					const sigPart = envItem.signature ? `:${envItem.signature}:${envItem.recipient || ''}:${envItem.signedAt ?? ''}:${envItem.sigNonce || ''}` : ''
					const memoKey = `${envItem.ciphertext}:${envItem.iv || ''}:${aadPart}:${envItem.kid || ''}${sigPart}`
					try {
						if (!localMemo.has(memoKey)) {
							localMemo.set(
								memoKey,
								batchSession
									? this._decryptValueWithSession(envItem, envelopeOptions, batchSession)
									: this.decryptValue(envItem, envelopeOptions)
							)
						}
						return await localMemo.get(memoKey)!
					} catch (err: unknown) {
						return this._handleDecryptError(err instanceof Error ? err : new Error(String(err)), envItem, '', envItem, rowIndex, envelopeOptions)
					}
				}
				if (typeof item === 'object' && !ArrayBuffer.isView(item) && !(item instanceof ArrayBuffer)) {
					return this._decryptRecordFields(item as Record<string, unknown>, options, rowIndex, localMemo, batchSession)
				}
				if (options?.strict) {
					const err = new Error(`[${this.constructor.name}] Strict decryption violation: unencrypted primitive or non-envelope payload cannot be accepted under strict mode.`)
					return this._handleDecryptError(err, item, '', item, rowIndex, options)
				}
				return item
			}

			try {
				if (payload.length <= 100) {
					return await Promise.all(payload.map((item, index) => decryptRow(item, index)))
				}
				const batchSize = 1000
				const results = new Array(payload.length)
				for (let i = 0; i < payload.length; i += batchSize) {
					const end = Math.min(i + batchSize, payload.length)
					const chunkRes = await Promise.all(payload.slice(i, end).map((item, localIdx) => decryptRow(item, i + localIdx)))
					for (let j = 0; j < chunkRes.length; j++) results[i + j] = chunkRes[j]
					if (end < payload.length && i > 0 && i % 5000 === 0) {
						await new Promise(r => setTimeout(r, 0))
					}
				}
				return results
			} finally {
				batchSession?.dispose?.()
			}
		}

		if (typeof payload === 'object' && !ArrayBuffer.isView(payload) && !(payload instanceof ArrayBuffer)) {
			const batchSession = this._beginDecryptBatchSession(options)
			try {
				return await this._decryptRecordFields(payload as Record<string, unknown>, options, undefined, undefined, batchSession)
			} finally {
				batchSession?.dispose?.()
			}
		}

		if (options?.strict) {
			const err = new Error(`[${this.constructor.name}] Strict decryption violation: unencrypted primitive or non-envelope payload cannot be accepted under strict mode.`)
			return this._handleDecryptError(err, payload, '', payload, undefined, options)
		}

		return payload
	}
}

export function normalizeUrl(rawUrl?: string, options?: INormalizeUrlOptions): string {
	return AEncryptionProvider.normalizeUrl(rawUrl, options)
}
