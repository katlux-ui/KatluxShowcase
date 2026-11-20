import type {
	IEncryptionProvider,
	IEncryptedPayload,
	IEncryptionContext,
	IFieldEncryptionContext,
	IBaseEncryptionProviderOptions,
	IKeyPair,
	IKeyPinningStore,
	IVerifyAndPinOptions,
	TKeyProvider,
	TRawKey,
	IBlindIndexOptions,
	TEncryptionAlgorithm
} from './types'
import {
	safeSetProperty,
	isAuthOrDecryptionError,
	areKeysIdentical,
	attachSaltDerivationBudget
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

export interface IDecryptBatchSession {
	dispose?(): void
}

/**
 * Foundational abstract base class for all Katlux encryption provider implementations.
 * Provides key storage, lifecycle management, reusable value-level traversal,
 * and enforces the isomorphic IEncryptionProvider contract.
 */
export abstract class AEncryptionProvider implements IEncryptionProvider {
	protected defaultKey?: TKeyProvider | IKeyPair
	protected _hmacKey?: TKeyProvider
	protected keys?: Record<string, TKeyProvider | IKeyPair>
	protected activeKid?: string
	protected allowedKids?: string[]
	protected allowedAlgorithms?: TEncryptionAlgorithm[]
	protected defaultAllowedAlgorithms: TEncryptionAlgorithm[] = ['AES-GCM']
	protected allowInsecureKdf?: boolean
	protected allowUnboundAadFallback?: boolean
	protected maxAllowedIterations?: number
	protected maxSaltDerivations?: number
	protected pinningStore?: IKeyPinningStore
	protected pinEntityId?: string
	protected pinningOptions?: Partial<Omit<IVerifyAndPinOptions, 'store'>> & { store?: IKeyPinningStore }
	protected senderSigningPrivateKey?: CryptoKey
	protected senderVerifyPublicKey?: CryptoKey
	protected requireSenderSignature?: boolean
	protected _configuredKid?: string
	protected _usesAsymmetricEnvelopeSignature = false

	constructor(
		key?: TKeyProvider | IKeyPair | any,
		options?: IBaseEncryptionProviderOptions
	) {
		if (
			key &&
			typeof key === 'object' &&
			!('algorithm' in key) &&
			!('publicKey' in key) &&
			!ArrayBuffer.isView(key) &&
			!(key instanceof ArrayBuffer) &&
			(key.keys || key.activeKid || key.allowedKids)
		) {
			options = key
			key = undefined
		}
		if (key !== undefined) this.defaultKey = key
		if (options?.kid || options?.keyId) this._configuredKid = options.kid || options.keyId
		if (options?.keys) this.keys = options.keys
		if (options?.activeKid) this.activeKid = options.activeKid
		if (options?.allowedKids) this.allowedKids = options.allowedKids
		if (options?.allowedAlgorithms) this.allowedAlgorithms = options.allowedAlgorithms
		if (options?.hmacKey) {
			const activeDataKey = (this.keys && this.activeKid ? this.keys[this.activeKid] : undefined) || this.defaultKey
			if (activeDataKey && areKeysIdentical(activeDataKey, options.hmacKey)) {
				throw new Error('[AEncryptionProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
			}
			this._hmacKey = options.hmacKey
		}
		if (options?.allowInsecureKdf !== undefined) this.allowInsecureKdf = options.allowInsecureKdf
		if (options?.allowUnboundAadFallback !== undefined) this.allowUnboundAadFallback = options.allowUnboundAadFallback
		if (options?.maxAllowedIterations !== undefined) this.maxAllowedIterations = options.maxAllowedIterations
		if (options?.maxSaltDerivations !== undefined) this.maxSaltDerivations = options.maxSaltDerivations
		if (options?.pinningStore !== undefined) this.pinningStore = options.pinningStore
		if (options?.pinEntityId !== undefined) this.pinEntityId = options.pinEntityId
		if (options?.pinningOptions !== undefined) this.pinningOptions = options.pinningOptions
		if (options?.senderSigningPrivateKey !== undefined) this.senderSigningPrivateKey = options.senderSigningPrivateKey
		if (options?.senderVerifyPublicKey !== undefined) this.senderVerifyPublicKey = options.senderVerifyPublicKey
		if (options?.requireSenderSignature !== undefined) this.requireSenderSignature = options.requireSenderSignature
	}

	protected _getAsymmetricSecurityDefaults(): IAsymmetricSecurityDefaults {
		return {
			pinningStore: this.pinningStore,
			pinEntityId: this.pinEntityId,
			pinningOptions: this.pinningOptions,
			senderSigningPrivateKey: this.senderSigningPrivateKey,
			senderVerifyPublicKey: this.senderVerifyPublicKey,
			requireSenderSignature: this.requireSenderSignature
		}
	}

	/**
	 * Enforces the symmetric KDF strategy allow-list (`pbkdf2`, `hkdf`, `none`)
	 * and disallows `kdf: 'none'` for encryption or without `allowInsecureKdf: true` on decrypt.
	 */
	protected _assertKdfAllowed(kdf: string, isEncrypt: boolean, options?: IEncryptionContext): void {
		if (kdf !== 'pbkdf2' && kdf !== 'hkdf' && kdf !== 'none') {
			throw new Error(`[${this.constructor.name}] Unsupported KDF strategy: '${kdf}'. Expected 'pbkdf2', 'hkdf', or 'none'.`)
		}
		if (kdf === 'none') {
			if (isEncrypt) {
				throw new Error(`[${this.constructor.name}] ERR_INSECURE_KDF: Encryption with kdf: 'none' is disallowed.`)
			}
			const allowInsecure = Boolean(options?.allowInsecureKdf ?? this.allowInsecureKdf)
			if (!allowInsecure) {
				throw new Error(`[${this.constructor.name}] ERR_INSECURE_KDF: Decrypting legacy envelopes with kdf: 'none' (or missing kdf) requires allowInsecureKdf: true.`)
			}
		}
	}

	setDefaultKey(key: TKeyProvider | IKeyPair): void {
		if (key && this._hmacKey && areKeysIdentical(key, this._hmacKey)) {
			throw new Error('[AEncryptionProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
		}
		this.defaultKey = key || undefined
	}

	getDefaultKey(): TKeyProvider | IKeyPair | undefined {
		return this.defaultKey
	}

	setKeyring(keys: Record<string, TKeyProvider | IKeyPair>, activeKid?: string): void {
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
		const activeDataKey = (this.keys && this.activeKid ? this.keys[this.activeKid] : undefined) || this.defaultKey
		if (key && activeDataKey && areKeysIdentical(activeDataKey, key)) {
			throw new Error('[AEncryptionProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
		}
		this._hmacKey = key || undefined
	}

	getHmacKey(): TKeyProvider | undefined {
		return this._hmacKey
	}

	async computeBlindIndex(
		value: any,
		hmacKeyOrOptions?: CryptoKey | TKeyProvider | IBlindIndexOptions,
		options?: IBlindIndexOptions
	): Promise<string> {
		if (value === null || value === undefined) return ''

		let actualHmacKey: CryptoKey | TKeyProvider | undefined
		let actualOptions: IBlindIndexOptions | undefined

		if (
			hmacKeyOrOptions &&
			typeof hmacKeyOrOptions === 'object' &&
			!('algorithm' in hmacKeyOrOptions) &&
			!(hmacKeyOrOptions instanceof Uint8Array) &&
			typeof hmacKeyOrOptions !== 'function' &&
			('field' in hmacKeyOrOptions || 'type' in hmacKeyOrOptions || 'locale' in hmacKeyOrOptions || 'asciiFold' in hmacKeyOrOptions)
		) {
			actualOptions = hmacKeyOrOptions as IBlindIndexOptions
		} else {
			actualHmacKey = hmacKeyOrOptions as CryptoKey | TKeyProvider | undefined
			actualOptions = options
		}

		const keyMaterial = actualHmacKey || this._hmacKey
		if (!keyMaterial) {
			throw new Error('[AEncryptionProvider] ERR_BIDX_MISSING_HMAC_KEY: computeBlindIndex requires a dedicated HMAC key. Configure hmacKey or pass a key directly.')
		}

		const activeDataKey = (this.keys && this.activeKid ? this.keys[this.activeKid] : undefined) || this.defaultKey
		if (activeDataKey && areKeysIdentical(activeDataKey, keyMaterial)) {
			throw new Error('[AEncryptionProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
		}

		const importedHmacKey = await CKeyManager.deriveBlindIndexHmacKey(keyMaterial)
		return CKeyManager.computeBlindIndex(value, importedHmacKey, actualOptions)
	}

	async warmupKey(_options?: IEncryptionContext): Promise<void> {
		// Default: no-op. Override in providers that maintain a key cache.
	}

	protected async resolveRawKey(keyProvider?: TKeyProvider | IKeyPair | any): Promise<TRawKey> {
		const target = keyProvider || (this.keys && this.activeKid ? this.keys[this.activeKid] : undefined) || this.defaultKey
		if (!target) {
			throw new Error(
				`[${this.constructor.name}] No encryption key or keyProvider was supplied. Key cannot be empty or undefined. ` +
				`A valid key must be supplied from your authentication or secret management system.`
			)
		}
		const rawKey = typeof target === 'function' ? await target() : target
		if (
			!rawKey ||
			(typeof rawKey === 'string' && rawKey.trim().length === 0) ||
			(typeof rawKey === 'object' && 'byteLength' in rawKey && (rawKey as any).byteLength === 0)
		) {
			throw new Error(
				`[${this.constructor.name}] No encryption key or keyProvider was supplied. Key provider resolved to empty or undefined key.`
			)
		}
		return rawKey
	}

	static isEncrypted(payload: any): boolean {
		if (!payload || typeof payload !== 'object') return false
		return payload.__encrypted === true && typeof payload.ciphertext === 'string' && typeof payload.iv === 'string'
	}

	isEncrypted(payload: any): boolean {
		return AEncryptionProvider.isEncrypted(payload)
	}

	clearKeys(): void {
		this.defaultKey = undefined
		this.keys = undefined
		this.activeKid = undefined
		this.allowedKids = undefined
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

	static normalizeUrl(rawUrl?: string): string {
		return normalizeAadUrl(rawUrl)
	}

	protected _normalizeUrl(rawUrl?: string): string {
		return normalizeAadUrl(rawUrl)
	}

	protected _resolveEffectiveAad(options?: IEncryptionContext, _isDecrypt = false): string | Uint8Array | ArrayBuffer | undefined {
		return resolveEffectiveAad(options)
	}

	protected _bindFieldAad(data: any, field: string, options?: IEncryptionContext): IEncryptionContext {
		return bindFieldAad(data, field, options)
	}

	protected _validateEnvelopeMetadata(payload: any, options?: IEncryptionContext): Error | undefined {
		const activeKey = this._resolveDecryptionKeyForEnvelope(payload, options) || this._getActiveDecryptionKey()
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

	protected _isRawKeyOrCryptoKey(key: any): boolean {
		return isRawKeyOrCryptoKey(key)
	}

	protected _resolveStrictViolationKeys(
		record: Record<string, any>,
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
		let effectiveKey = options?.key
		let effectiveKid = options?.kid || effectiveActiveKid

		if (effectiveKeys && effectiveActiveKid) {
			if (effectiveKeys[effectiveActiveKid]) {
				effectiveKey = options?.key || effectiveKeys[effectiveActiveKid]
				effectiveKid = effectiveActiveKid
			} else if (!options?.key && !options?.publicKey && !options?.recipientPublicKey) {
				throw new Error(`[${this.constructor.name}] Active kid '${effectiveActiveKid}' not found in keyring keys.`)
			}
		} else if (effectiveKeys && !effectiveKey) {
			const kids = Object.keys(effectiveKeys)
			if (kids.length > 0) {
				effectiveKid = kids[0]
				effectiveKey = effectiveKeys[kids[0]]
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
		payload: any,
		options?: IEncryptionContext
	): TKeyProvider | IKeyPair | undefined {
		const effectiveKeys = options?.keys || this.keys
		const effectiveActiveKid = options?.activeKid || this.activeKid

		if (payload && typeof payload === 'object' && payload.kid && effectiveKeys && effectiveKeys[payload.kid]) {
			return effectiveKeys[payload.kid]
		}
		if (effectiveKeys && effectiveActiveKid && effectiveKeys[effectiveActiveKid]) {
			return effectiveKeys[effectiveActiveKid]
		}
		return options?.key || this._getDefaultFallbackKey() || this.defaultKey
	}

	protected _handleDecryptError(
		err: Error,
		record: any,
		field: string,
		value: any,
		index: number | undefined,
		options?: IEncryptionContext
	): any {
		return handleDecryptError(err, record, field, value, index, options)
	}

	protected abstract _assertSupportedEnvelopeAlgorithm(alg?: string): void
	protected abstract _resolveEncryptKeyMaterial(options?: IEncryptionContext, session?: IEncryptRecordSession): Promise<any>
	protected abstract _sealPayload(
		plaintextBytes: Uint8Array,
		keyMaterial: any,
		aadBytes: Uint8Array | undefined,
		options?: IEncryptionContext
	): Promise<IEncryptedPayload>
	protected abstract _resolveDecryptKeyMaterial(
		payload: IEncryptedPayload,
		options?: IEncryptionContext,
		session?: IDecryptBatchSession
	): Promise<any>
	protected abstract _unsealPayload(
		payload: IEncryptedPayload,
		keyMaterial: any,
		aadBytes: Uint8Array | undefined,
		options?: IEncryptionContext
	): Promise<ArrayBuffer | Uint8Array>

	protected _releaseEncryptKeyMaterial(_keyMaterial: any, _session?: IEncryptRecordSession): void {}
	protected _releaseDecryptKeyMaterial(_keyMaterial: any, _session?: IDecryptBatchSession): void {}

	protected async _beginEncryptRecordSession(_options?: IEncryptionContext): Promise<IEncryptRecordSession | undefined> {
		return undefined
	}

	protected _beginDecryptBatchSession(_options?: IEncryptionContext): IDecryptBatchSession | undefined {
		return undefined
	}

	protected _prepareFieldDecryptContext(
		_item: Record<string, any>,
		_field: string,
		payload: IEncryptedPayload,
		options?: IEncryptionContext
	): { payload: IEncryptedPayload; options?: IEncryptionContext } {
		return { payload, options }
	}

	protected _finalizeDecryptedRecord(
		_item: Record<string, any>,
		_result: Record<string, any>,
		_options?: IEncryptionContext
	): void {}

	private async _encryptValueWithSession(
		value: any,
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
				return signAsymmetricEnvelope(envelope, resolvedOptions, this._getAsymmetricSecurityDefaults())
			}
			return envelope
		} finally {
			this._releaseEncryptKeyMaterial(keyMaterial, session)
		}
	}

	private async _decryptEnvelopeWithAadFallback(
		payload: IEncryptedPayload,
		keyMaterial: any,
		options?: IEncryptionContext
	): Promise<any> {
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
		} catch (firstErr: any) {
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
		session?: IDecryptBatchSession
	): Promise<any> {
		options = attachSaltDerivationBudget(options, this.maxSaltDerivations)
		try {
			const metaErr = this._validateEnvelopeMetadata(payload, options)
			if (metaErr) throw metaErr
			this._assertSupportedEnvelopeAlgorithm(payload.alg)
			if (!payload.iv) {
				throw new Error(`[${this.constructor.name}] Decryption rejected: missing IV in envelope`)
			}
			if (this._usesAsymmetricEnvelopeSignature) {
				await verifyAsymmetricEnvelopeSignature(this.constructor.name, payload, options, this._getAsymmetricSecurityDefaults())
			}
			const keyMaterial = await this._resolveDecryptKeyMaterial(payload, options, session)
			try {
				return await this._decryptEnvelopeWithAadFallback(payload, keyMaterial, options)
			} finally {
				this._releaseDecryptKeyMaterial(keyMaterial, session)
			}
		} catch (err: any) {
			throw normalizeDecryptError(err, this.constructor.name)
		}
	}

	async encryptValue(value: any, options?: IEncryptionContext): Promise<IEncryptedPayload> {
		return this._encryptValueWithSession(value, options, undefined)
	}

	async decryptValue(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<any> {
		return this._decryptValueWithSession(payload, options, undefined)
	}

	async encryptField(value: any, context?: IFieldEncryptionContext): Promise<IEncryptedPayload> {
		if (value === undefined || value === null) return value as any
		if (this.isEncrypted(value)) return value
		return this.encryptValue(value, buildSingleFieldContextOptions(context))
	}

	async decryptField(envelope: IEncryptedPayload, context?: IFieldEncryptionContext): Promise<any> {
		if (!this.isEncrypted(envelope)) return envelope
		const boundOptions = attachSaltDerivationBudget(buildSingleFieldContextOptions(context), this.maxSaltDerivations)
		return this.decryptValue(envelope, boundOptions)
	}

	async encrypt(data: any, options?: IEncryptionContext): Promise<any> {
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
				const itemOptions = { ...options, _warmed: true }
				return Promise.all(data.map(item => this.encrypt(item, itemOptions)))
			}
			if (options?.valueEncryption === true) {
				await this.warmupKey(options)
				const itemOptions = { ...options, _warmed: true }
				return Promise.all(data.map(item => this.encrypt(item, itemOptions)))
			}
			return this.encryptValue(data, options)
		}

		const keysToEncrypt = resolveRecordKeysToEncrypt(data, options, v => this.isEncrypted(v))
		if (keysToEncrypt !== null) {
			if (keysToEncrypt.length === 0) {
				return options?.valueEncryption === true && (!options.fields || options.fields.length === 0)
					? { ...data }
					: data
			}
			if (!(options as any)?._warmed) await this.warmupKey(options)
			const recordSession = await this._beginEncryptRecordSession(options)
			try {
				const result: Record<string, any> = { ...data }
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
		item: Record<string, any>,
		options: IEncryptionContext | undefined,
		rowIndex: number | undefined,
		localMemo?: Map<string, Promise<any>>,
		batchSession?: IDecryptBatchSession
	): Promise<any> {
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
				const rawEnv = item[key]
				const fieldCtx = this._prepareFieldDecryptContext(item, key, rawEnv, options)
				const env = fieldCtx.payload
				const fieldInputOptions = fieldCtx.options
				const envelopeKey = this._resolveDecryptionKeyForEnvelope(env, fieldInputOptions)
				const baseOptions = envelopeKey !== fieldInputOptions?.key ? { ...fieldInputOptions, key: envelopeKey } : fieldInputOptions
				const boundOptions = this._bindFieldAad(item, key, baseOptions)

				const runFieldDecrypt = async () => {
					if (!batchSession) {
						try {
							return await this.decryptValue(env, boundOptions)
						} catch (err: any) {
							if (isAuthOrDecryptionError(err)) {
								const fallbackOptsList = buildFieldAadFallbackOptions(
									boundOptions,
									baseOptions,
									key,
									options,
									this.allowUnboundAadFallback
								)
								for (const fallbackOpts of fallbackOptsList) {
									try {
										return await this.decryptValue(env, fallbackOpts)
									} catch {
										// continue to next fallback
									}
								}
							}
							throw err
						}
					}

					try {
						const metaErr = this._validateEnvelopeMetadata(env, boundOptions)
						if (metaErr) throw metaErr
						this._assertSupportedEnvelopeAlgorithm(env.alg)
						if (!env.iv) {
							throw new Error(`[${this.constructor.name}] Decryption rejected: missing IV in envelope`)
						}
						if (this._usesAsymmetricEnvelopeSignature) {
							await verifyAsymmetricEnvelopeSignature(this.constructor.name, env, boundOptions, this._getAsymmetricSecurityDefaults())
						}
						const keyMaterial = await this._resolveDecryptKeyMaterial(env, boundOptions, batchSession)
						try {
							try {
								return await this._decryptEnvelopeWithAadFallback(env, keyMaterial, boundOptions)
							} catch (err: any) {
								if (isAuthOrDecryptionError(err)) {
									const fallbackOptsList = buildFieldAadFallbackOptions(
										boundOptions,
										baseOptions,
										key,
										options,
										this.allowUnboundAadFallback
									)
									for (const fallbackOpts of fallbackOptsList) {
										try {
											return await this._decryptEnvelopeWithAadFallback(env, keyMaterial, fallbackOpts)
										} catch {
											// continue to next fallback
										}
									}
								}
								throw err
							}
						} finally {
							this._releaseDecryptKeyMaterial(keyMaterial, batchSession)
						}
					} catch (err: any) {
						throw normalizeDecryptError(err, this.constructor.name)
					}
				}

				try {
					let decryptedVal: any
					if (localMemo) {
						const aadPart = boundOptions.aad ? (typeof boundOptions.aad === 'string' ? boundOptions.aad : '') : ''
						const memoKey = `${env.ciphertext}:${env.iv || ''}:${aadPart}:${env.kid || ''}`
						if (!localMemo.has(memoKey)) localMemo.set(memoKey, runFieldDecrypt())
						decryptedVal = await localMemo.get(memoKey)!
					} else {
						decryptedVal = await runFieldDecrypt()
					}
					safeSetProperty(result, key, decryptedVal)
				} catch (err: any) {
					safeSetProperty(result, key, this._handleDecryptError(err, result, key, rawEnv, rowIndex, boundOptions))
				}
			})
		)

		this._finalizeDecryptedRecord(item, result, options)
		return result
	}

	async decrypt(payload: any, options?: IEncryptionContext): Promise<any> {
		if (payload === undefined || payload === null) return payload
		options = attachSaltDerivationBudget(options, this.maxSaltDerivations)

		if (this.isEncrypted(payload)) {
			const envelopeKey = this._resolveDecryptionKeyForEnvelope(payload, options)
			const envelopeOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
			try {
				return await this.decryptValue(payload, envelopeOptions)
			} catch (err: any) {
				return this._handleDecryptError(err, payload, '', payload, undefined, envelopeOptions)
			}
		}

		if (Array.isArray(payload)) {
			if (payload.length === 0) return payload
			const localMemo = new Map<string, Promise<any>>()
			const batchSession = this._beginDecryptBatchSession(options)

			const decryptRow = async (item: any, rowIndex?: number) => {
				if (item === undefined || item === null) return item
				if (this.isEncrypted(item)) {
					const envelopeKey = this._resolveDecryptionKeyForEnvelope(item, options)
					const envelopeOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
					const aadPart = options?.aad ? (typeof options.aad === 'string' ? options.aad : '') : ''
					const memoKey = `${item.ciphertext}:${item.iv || ''}:${aadPart}:${item.kid || ''}`
					try {
						if (!localMemo.has(memoKey)) {
							localMemo.set(
								memoKey,
								batchSession
									? this._decryptValueWithSession(item, envelopeOptions, batchSession)
									: this.decryptValue(item, envelopeOptions)
							)
						}
						return await localMemo.get(memoKey)!
					} catch (err: any) {
						return this._handleDecryptError(err, item, '', item, rowIndex, envelopeOptions)
					}
				}
				if (typeof item === 'object' && !ArrayBuffer.isView(item) && !(item instanceof ArrayBuffer)) {
					return this._decryptRecordFields(item, options, rowIndex, localMemo, batchSession)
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
				return await this._decryptRecordFields(payload, options, undefined, undefined, batchSession)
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

export function normalizeUrl(rawUrl?: string): string {
	return AEncryptionProvider.normalizeUrl(rawUrl)
}
