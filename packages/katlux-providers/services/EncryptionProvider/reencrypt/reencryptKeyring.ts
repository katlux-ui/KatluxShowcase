import { CKeyManager } from '../CKeyManager'
import {
	getSubtleCrypto,
	textEncoder,
	escapeAadComponent,
	getSafeKeyIdentifier,
	DEFAULT_MAX_ALLOWED_ITERATIONS,
	attachSaltDerivationBudget,
	acquireSaltDerivationSlot
} from '../cryptoUtils'
import type {
	IEncryptedPayload,
	IReencryptBatchOptions
} from '../types'

/**
 * Extracts a record's primary key using standard Katlux primary key fallbacks
 * (`id`, `_id`, `uuid`, `key`).
 */
export function extractDefaultRowId(row: any): any {
	if (row && typeof row === 'object') {
		if (row.id !== undefined && row.id !== null) return row.id
		if (row._id !== undefined && row._id !== null) return row._id
		if (row.uuid !== undefined && row.uuid !== null) return row.uuid
		if (row.key !== undefined && row.key !== null) return row.key
	}
	return undefined
}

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
	const base = baseAad || ''
	let rawRecId: any
	if (recordId !== undefined && recordId !== null && recordId !== '') {
		rawRecId = recordId
	} else if (getRowId) {
		rawRecId = getRowId(row)
	} else {
		rawRecId = extractDefaultRowId(row)
	}
	const recId = rawRecId !== undefined && rawRecId !== null && rawRecId !== '' ? String(rawRecId) : ''
	const recordPart = recId ? `|record:${escapeAadComponent(recId)}` : ''
	let contextPart = ''
	if (aadFields && aadFields.length > 0 && row && typeof row === 'object') {
		const sortedFields = [...aadFields].sort()
		const parts: string[] = []
		for (const f of sortedFields) {
			const v = row[f]
			let serialized = ''
			if (v === null) {
				serialized = 'null'
			} else if (v !== undefined) {
				serialized = typeof v === 'object' ? JSON.stringify(v) : String(v)
			}
			parts.push(`${escapeAadComponent(f)}=${escapeAadComponent(serialized)}`)
		}
		contextPart = `|ctx:${parts.join(',')}`
	}
	return `aad:${base}${recordPart}${contextPart}|field:${escapeAadComponent(field)}`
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
	if (options.buildAad) {
		const customAad = options.buildAad(row, field)
		if (customAad) {
			return typeof customAad === 'string'
				? textEncoder.encode(customAad)
				: (customAad instanceof Uint8Array ? customAad : new Uint8Array(customAad))
		}
		return undefined
	}
	if (envelope.aad !== false) {
		const aadStr = buildAadString(row, field, options.baseAad, options.aadFields, rowId, getRowId)
		return textEncoder.encode(aadStr)
	}
	return undefined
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
 * For string passphrases, derives AES-GCM key using PBKDF2 (310,000 iterations) by default,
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
	defaultIterations: number = 310_000,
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

		const iterations = rawIter || defaultIterations || 310_000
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

		let keyProv = options.keyring[kid]
		if (!keyProv) {
			if (!envelope?.kid && Object.keys(options.keyring).length === 1) {
				keyProv = options.keyring[Object.keys(options.keyring)[0]]
			} else {
				const missingErr = new Error(`[reencryptBatch] ERR_REKEY_KEY_MISSING: Key '${kid}' was not found in keyring.`)
				;(missingErr as any).code = 'ERR_REKEY_KEY_MISSING'
				throw missingErr
			}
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

