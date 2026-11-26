import { CKeyManager } from '../CKeyManager'
import {
	getSubtleCrypto,
	textEncoder,
	extractDefaultRowId,
	buildCanonicalFieldAad,
	getSafeKeyIdentifier,
	DEFAULT_PBKDF2_ITERATIONS,
	DEFAULT_MAX_ALLOWED_ITERATIONS,
	attachSaltDerivationBudget,
	acquireSaltDerivationSlot,
	lookupKeyringEntry,
	getKeyringKids
} from '../cryptoUtils'
import type {
	IEncryptedPayload,
	IReencryptBatchOptions
} from '../types'

export { extractDefaultRowId }

/**
 * Builds standard contextual AAD string matching Katlux AEAD convention.
 * Prioritizes explicit `recordId`, then `getRowId(row)`, then standard PK fallbacks (`id`, `_id`, `uuid`, `key`).
 */
export function buildAadString(
	row: any,
	field: string,
	baseAad?: string,
	aadFields?: string[],
	recordId?: string | number,
	getRowId?: (row: any) => string | number | undefined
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

/**
 * Resolves the encoded AAD bytes for a field envelope using `options.buildAad` or `buildAadString`.
 */
export function resolveFieldAad<TRow>(
	row: TRow,
	field: string,
	envelope: IEncryptedPayload,
	rowId: string | number | undefined,
	getRowId: (r: TRow) => string | number | undefined,
	options: IReencryptBatchOptions<TRow>
): Uint8Array | undefined {
	const allowUnboundFallback = !options.strict && Boolean(options.allowUnboundAadFallback)
	if (options.buildAad) {
		const customAad = options.buildAad(row, field)
		if (customAad) {
			if (envelope.aad === false && !allowUnboundFallback) {
				const code = options.strict ? 'ERR_STRICT_AAD_VIOLATION' : 'ERR_AAD_VIOLATION'
				throw new Error(
					`[reencryptBatch] ${code}: Envelope for field '${field}' explicitly specifies aad=false while AAD is required.`
				)
			}
			return typeof customAad === 'string'
				? textEncoder.encode(customAad)
				: (customAad instanceof Uint8Array ? customAad : new Uint8Array(customAad))
		}
		if (envelope.aad === true) {
			const code = options.strict ? 'ERR_STRICT_AAD_VIOLATION' : 'ERR_AAD_VIOLATION'
			throw new Error(
				`[reencryptBatch] ${code}: Envelope for field '${field}' requires AAD (aad=true), but buildAad returned empty.`
			)
		}
		return undefined
	}
	if (envelope.aad === false) {
		if (!allowUnboundFallback) {
			const code = options.strict ? 'ERR_STRICT_AAD_VIOLATION' : 'ERR_AAD_VIOLATION'
			throw new Error(
				`[reencryptBatch] ${code}: Envelope for field '${field}' explicitly specifies aad=false while AAD is enforced.`
			)
		}
		return undefined
	}
	const aadStr = buildAadString(row, field, options.baseAad, options.aadFields, rowId, getRowId)
	return textEncoder.encode(aadStr)
}

/**
 * Decodes base64 IV and ciphertext (concatenating detached GCM tag if present) from an envelope.
 */
export function decodeEnvelopeBytes(envelope: IEncryptedPayload): { ivBytes: Uint8Array; ciphertextBytes: Uint8Array } {
	const ivBytes = CKeyManager.fromBase64(envelope.iv!)
	let ciphertextBytes = CKeyManager.fromBase64(envelope.ciphertext)
	if (envelope.tag) {
		const tagBytes = CKeyManager.fromBase64(envelope.tag)
		const combined = new Uint8Array(ciphertextBytes.length + tagBytes.length)
		combined.set(ciphertextBytes, 0)
		combined.set(tagBytes, ciphertextBytes.length)
		ciphertextBytes = combined
	}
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
 * Resolves a key provider entry from the keyring into a valid Web Crypto CryptoKey.
 * For string passphrases, derives AES-GCM key using PBKDF2 (600,000 iterations) by default,
 * preserving salt and KDF metadata from the source envelope or generating a fresh salt.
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
		saltBudget?: Record<string, any>
	}
): Promise<IResolvedKeyringKey> {
	const resolved: any = typeof keyProv === 'function' ? await keyProv() : keyProv

	if (resolved && typeof resolved === 'object' && resolved.algorithm) {
		return { key: resolved as CryptoKey }
	}

	const subtle = getSubtleCrypto()
	if (resolved instanceof Uint8Array || resolved instanceof ArrayBuffer) {
		const key = await subtle.importKey('raw', resolved as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
		return { key }
	}

	if (typeof resolved === 'string') {
		const rawKdf = kdfContext?.kdf?.toLowerCase() || defaultKdf
		const kdf = (rawKdf === 'raw' || rawKdf === 'direct' ? 'none' : rawKdf) as 'pbkdf2' | 'hkdf' | 'none'

		if (kdf === 'none') {
			if (options?.strict && !options?.allowInsecureKdf) {
				const err = new Error(
					`[reencryptBatch] ERR_INSECURE_KDF: Envelope with kdf: "none" (or missing kdf) is rejected under strict mode. Set allowInsecureKdf: true to permit insecure raw SHA-256 KDF.`
				)
				;(err as any).code = 'ERR_INSECURE_KDF'
				throw err
			}

			const phraseBytes = textEncoder.encode(resolved)
			try {
				const hash = await subtle.digest('SHA-256', phraseBytes)
				const key = await subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
				return { key }
			} finally {
				phraseBytes.fill(0)
			}
		}

		const maxAllowed = options?.maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
		const rawIter = kdfContext?.iter
		if (rawIter !== undefined && rawIter > maxAllowed) {
			const err = new Error(
				`[reencryptBatch] ERR_EXCESSIVE_KDF_ITERATIONS: Envelope specifies ${rawIter} iterations, exceeding the maximum allowed ceiling of ${maxAllowed}.`
			)
			;(err as any).code = 'ERR_EXCESSIVE_KDF_ITERATIONS'
			throw err
		}

		const iterations = rawIter || defaultIterations || DEFAULT_PBKDF2_ITERATIONS
		const salt = kdfContext?.salt || saltOverride

		const deriveTask = () => CKeyManager.deriveKey(resolved, {
			kdf,
			salt,
			iterations,
			hash: 'SHA-256'
		})

		const derived = (kdf === 'pbkdf2' && options?.saltBudget)
			? await acquireSaltDerivationSlot(
				options.saltBudget,
				`${kid}:${getSafeKeyIdentifier(resolved)}:pbkdf2:${iterations}:${salt || ''}`,
				deriveTask
			)
			: await deriveTask()

		return {
			key: derived.key,
			kdfMeta: {
				salt: derived.salt,
				kdf: kdf === 'pbkdf2' ? 'pbkdf2' : 'hkdf',
				...(kdf === 'pbkdf2' ? { iter: iterations } : {})
			}
		}
	}

	throw new Error(`[reencryptBatch] ERR_REKEY_KEY_INVALID: Key '${kid}' in keyring has an unsupported type.`)
}

/** Creates a batch-scoped key resolver with per-(kid, salt, kdf, iter) caching. */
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
		const saltKey = envelope?.salt || ''
		const kdfKey = isLegacyUnsalted ? 'none' : (envelope?.kdf ? envelope.kdf.toLowerCase() : '')
		const iterKey = envelope?.iter || 0
		const cacheKey = `${kid}:${saltKey}:${kdfKey}:${iterKey}`

		const cached = keyCache.get(cacheKey)
		if (cached) return cached

		let keyProv = lookupKeyringEntry(options.keyring, kid)
		if (!keyProv && !envelope?.kid) {
			const kids = getKeyringKids(options.keyring)
			if (kids.length === 1) {
				keyProv = lookupKeyringEntry(options.keyring, kids[0])
			}
		}
		if (!keyProv) {
			const missingErr = new Error(`[reencryptBatch] ERR_REKEY_KEY_MISSING: Key '${kid}' was not found in keyring.`)
			;(missingErr as any).code = 'ERR_REKEY_KEY_MISSING'
			throw missingErr
		}

		const kdfContext = envelope
			? (isLegacyUnsalted ? { kdf: 'none' } : { salt: envelope.salt, kdf: envelope.kdf, iter: envelope.iter })
			: undefined

		const resolved = await resolveKeyringKey(
			kid,
			keyProv,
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
		keyCache.set(cacheKey, resolved.key)
		return resolved.key
	}
}

