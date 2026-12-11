import { CKeyManager } from '../CKeyManager'
import {
	textEncoder,
	extractDefaultRowId,
	buildCanonicalFieldAad,
	getSafeKeyIdentifier,
	getLruCacheEntry,
	setLruCacheEntry,
	DEFAULT_PBKDF2_ITERATIONS,
	assertKdfStrategyAllowed,
	assertValidKdfEnvelopePolicy,
	resolveAndValidatePbkdf2Iterations,
	attachSaltDerivationBudget,
	runWithSaltDerivationSlot,
	resolveKeyringEntry,
	resolveValidatedRawKey,
	isCryptoKeyLike,
	isBinaryKeyMaterial,
	importRawAesGcmKey,
	deriveLegacySha256AesGcmKey,
	type ISaltBudgetCarrier
} from '../cryptoUtils'
import {
	aadToBytes,
	combineCiphertextAndTag,
	resolveDecryptionAadOrThrow
} from '../encryptionHelpers'
import type {
	IEncryptedPayload,
	IReencryptBatchOptions
} from '../types'

export { extractDefaultRowId }

/**
 * Builds standard contextual AAD string matching Katlux AEAD convention.
 * Prioritizes explicit `recordId`, then `getRowId(row)`, then standard PK fallbacks (`id`, `_id`, `uuid`, `key`).
 */
export function buildAadString<TRow = unknown>(
	row: TRow,
	field: string,
	baseAad?: string,
	aadFields?: string[],
	recordId?: string | number,
	getRowId?: (row: TRow) => string | number | undefined
): string {
	return buildCanonicalFieldAad({
		data: row,
		field,
		baseAad,
		aadFields,
		recordId,
		getRowId
	})
}

export interface IFieldAadResolution {
	/** AAD bytes to try when decrypting the source envelope (`undefined` only for legacy `aad: false` with fallback enabled). */
	decryptAad: Uint8Array | undefined
	/** Non-empty bound AAD bytes that MUST be authenticated when re-encrypting the target envelope. */
	targetAad: Uint8Array
	/** Whether non-strict legacy unbound decryption fallback is permitted for this envelope. */
	allowUnboundFallback: boolean
}

/**
 * Resolves both inbound decryption AAD policy (delegated to `resolveDecryptionAadOrThrow`)
 * and mandatory outbound target AAD binding for a migrated field envelope.
 */
export function resolveFieldAadBinding<TRow>(
	row: TRow,
	field: string,
	envelope: IEncryptedPayload,
	rowId: string | number | undefined,
	getRowId: (r: TRow) => string | number | undefined,
	options: IReencryptBatchOptions<TRow>
): IFieldAadResolution {
	let targetAad: Uint8Array | undefined
	if (options.buildAad) {
		const customAad = options.buildAad(row, field)
		targetAad = aadToBytes(customAad)
		if (!targetAad) {
			const code = options.strict ? 'ERR_STRICT_AAD_VIOLATION' : 'ERR_AAD_VIOLATION'
			throw new Error(
				`[reencryptBatch] ${code}: Envelope for field '${field}' requires non-empty AAD binding, but buildAad returned empty.`
			)
		}
	} else {
		const aadStr = buildAadString(row, field, options.baseAad, options.aadFields, rowId, getRowId)
		targetAad = textEncoder.encode(aadStr)
	}

	const resolved = resolveDecryptionAadOrThrow(
		'reencryptBatch',
		envelope,
		targetAad,
		{
			strict: options.strict,
			aad: targetAad,
			allowUnboundAadFallback: options.allowUnboundAadFallback
		}
	)

	return {
		decryptAad: resolved.aadBytes,
		targetAad,
		allowUnboundFallback: resolved.canUseUnboundFallback
	}
}

/**
 * Resolves the encoded decryption AAD bytes for a field envelope using `resolveFieldAadBinding`.
 */
export function resolveFieldAad<TRow>(
	row: TRow,
	field: string,
	envelope: IEncryptedPayload,
	rowId: string | number | undefined,
	getRowId: (r: TRow) => string | number | undefined,
	options: IReencryptBatchOptions<TRow>
): Uint8Array | undefined {
	return resolveFieldAadBinding(row, field, envelope, rowId, getRowId, options).decryptAad
}

/**
 * Decodes base64 IV and ciphertext (concatenating and validating detached 16-byte GCM tag if present)
 * via the shared `combineCiphertextAndTag` primitive.
 */
export function decodeEnvelopeBytes(envelope: IEncryptedPayload): { ivBytes: Uint8Array; ciphertextBytes: Uint8Array } {
	const ivBytes = CKeyManager.fromBase64(envelope.iv!)
	const ciphertextBytes = combineCiphertextAndTag(envelope.ciphertext, envelope.tag, 16, 'reencryptBatch')
	return { ivBytes, ciphertextBytes }
}

export interface IResolvedKeyringKey {
	key: CryptoKey
	kdfMeta?: {
		salt: string
		kdf: string
		iter?: number
	}
}

/**
 * Resolves a key provider entry from the keyring into a valid Web Crypto CryptoKey
 * by delegating key-type validation, binary/legacy key import, and KDF floor/ceiling
 * enforcement to shared EncryptionProvider primitives.
 */
export async function resolveKeyringKey(
	kid: string,
	keyProv: CryptoKey | string | Uint8Array | (() => Promise<CryptoKey | string | Uint8Array>),
	kdfContext?: {
		salt?: string
		kdf?: string
		iter?: number
	},
	defaultKdf: 'pbkdf2' | 'hkdf' | 'none' = 'pbkdf2',
	defaultIterations: number = DEFAULT_PBKDF2_ITERATIONS,
	saltOverride?: string | Uint8Array,
	options?: {
		maxAllowedIterations?: number
		strict?: boolean
		allowInsecureKdf?: boolean
		saltBudget?: ISaltBudgetCarrier
	}
): Promise<IResolvedKeyringKey> {
	const resolved = await resolveValidatedRawKey(keyProv, {
		context: 'reencryptBatch',
		allowCryptoKey: true,
		allowCbcKeyPair: false,
		paramName: `key '${kid}'`
	})

	if (isCryptoKeyLike(resolved)) {
		return { key: resolved }
	}

	if (isBinaryKeyMaterial(resolved)) {
		const key = await importRawAesGcmKey(resolved, 'reencryptBatch')
		return { key }
	}

	const passphrase = resolved as string
	const isEncrypt = kdfContext === undefined
	const rawKdf = (kdfContext?.kdf || defaultKdf).toLowerCase()
	const kdf = rawKdf === 'raw' || rawKdf === 'direct' ? 'none' : rawKdf

	assertKdfStrategyAllowed(kdf, {
		context: 'reencryptBatch',
		isEncrypt,
		allowInsecureKdf: Boolean(options?.allowInsecureKdf),
		requireAllowInsecureForDecrypt: Boolean(options?.strict),
		decryptErrorMessage:
			'[reencryptBatch] ERR_INSECURE_KDF: Envelope with kdf: "none" (or missing kdf) is rejected under strict mode. Set allowInsecureKdf: true to permit insecure raw SHA-256 KDF.'
	})

	if (kdf === 'none') {
		const key = await deriveLegacySha256AesGcmKey(passphrase)
		return { key }
	}

	if (!isEncrypt) {
		assertValidKdfEnvelopePolicy({
			kdf,
			salt: kdfContext.salt,
			iterations: kdfContext.iter,
			requireSalt: true,
			maxAllowedIterations: options?.maxAllowedIterations,
			context: '[reencryptBatch]'
		})
	}

	const iterations = kdf === 'pbkdf2'
		? resolveAndValidatePbkdf2Iterations({
			iterationsOverride: kdfContext?.iter,
			defaultIterations,
			optionsMaxAllowed: options?.maxAllowedIterations,
			context: '[reencryptBatch]'
		})
		: undefined
	const salt = !isEncrypt ? kdfContext.salt : saltOverride

	const deriveTask = () => CKeyManager.deriveKey(passphrase, {
		kdf,
		salt,
		iterations,
		hash: 'SHA-256',
		maxAllowedIterations: options?.maxAllowedIterations
	})

	const derived = await runWithSaltDerivationSlot(
		kdf === 'pbkdf2' && Boolean(options?.saltBudget),
		options?.saltBudget,
		`${kid}:${getSafeKeyIdentifier(passphrase)}:pbkdf2:${iterations}:${salt || ''}`,
		deriveTask
	)

	return {
		key: derived.key,
		kdfMeta: {
			salt: derived.salt,
			kdf: kdf === 'pbkdf2' ? 'pbkdf2' : 'hkdf',
			...(kdf === 'pbkdf2' ? { iter: iterations } : {})
		}
	}
}

/** Creates a batch-scoped key resolver with bounded LRU per-(kid, salt, kdf, iter) caching. */
export function createBatchKeyLookup<TRow>(
	options: IReencryptBatchOptions<TRow>,
	defaultKdf: 'pbkdf2' | 'hkdf' | 'none',
	defaultIterations: number
): (kid: string, envelope?: IEncryptedPayload) => Promise<CryptoKey> {
	const keyCache = new Map<string, CryptoKey>()
	const saltBudget = attachSaltDerivationBudget(
		{ strict: options.strict, maxSaltDerivations: options.maxSaltDerivations },
		options.maxSaltDerivations
	)
	return async (kid: string, envelope?: IEncryptedPayload): Promise<CryptoKey> => {
		const isLegacyUnsalted = Boolean(envelope && !envelope.kdf && !envelope.salt)
		if (envelope && !isLegacyUnsalted) {
			assertValidKdfEnvelopePolicy({
				kdf: envelope.kdf,
				salt: envelope.salt,
				iterations: envelope.iter,
				requireSalt: true,
				maxAllowedIterations: options.maxAllowedIterations,
				context: '[reencryptBatch]'
			})
		}
		const saltKey = envelope?.salt || ''
		const kdfKey = isLegacyUnsalted ? 'none' : (envelope?.kdf ? envelope.kdf.toLowerCase() : '')
		const iterKey = envelope?.iter ?? 0
		const cacheKey = `${kid}:${saltKey}:${kdfKey}:${iterKey}`

		const cached = getLruCacheEntry(keyCache, cacheKey)
		if (cached) return cached

		const matched = resolveKeyringEntry(options.keyring, kid, {
			fallbackToSingleKey: true,
			hasExplicitEnvelopeKid: Boolean(envelope?.kid)
		})
		if (!matched) {
			const missingErr: Error & { code?: string } = new Error(`[reencryptBatch] ERR_REKEY_KEY_MISSING: Key '${kid}' was not found in keyring.`)
			missingErr.code = 'ERR_REKEY_KEY_MISSING'
			throw missingErr
		}

		const kdfContext = envelope
			? (isLegacyUnsalted ? { kdf: 'none' } : { salt: envelope.salt, kdf: envelope.kdf, iter: envelope.iter })
			: undefined

		const resolved = await resolveKeyringKey(
			matched.kid,
			matched.entry,
			kdfContext,
			defaultKdf,
			defaultIterations,
			undefined,
			{
				maxAllowedIterations: options.maxAllowedIterations,
				strict: options.strict,
				allowInsecureKdf: options.allowInsecureKdf,
				saltBudget
			}
		)
		setLruCacheEntry(keyCache, cacheKey, resolved.key)
		return resolved.key
	}
}

