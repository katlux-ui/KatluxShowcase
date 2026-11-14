/**
 * Katlux Batch Re-Encryption & Key Migration Orchestrator
 *
 * Implements storage-agnostic, memory-bounded batch re-encryption and
 * key migration pipelines for persistent datasets across key rotation lifecycles.
 */

import { CKeyManager } from './CKeyManager'
import { isEncrypted } from './index'
import { extractTrigrams } from './CSearchIndex'
import {
	getSubtleCrypto,
	textDecoder,
	textEncoder,
	escapeAadComponent,
	DEFAULT_MAX_ALLOWED_ITERATIONS
} from './cryptoUtils'
import type { INormalizeOptions } from '../utils/normalization'
import type {
	IEncryptedPayload,
	IReencryptBatchOptions,
	IReencryptBatchResult,
	IReencryptDatasetOptions,
	IMigrationProgress,
	IMigrationSummary
} from './types'

/**
 * Extracts a record's primary key using standard Katlux primary key fallbacks
 * (`id`, `_id`, `uuid`, `key`).
 */
function extractDefaultRowId(row: any): any {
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
function resolveFieldAad<TRow>(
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
function decodeEnvelopeBytes(envelope: IEncryptedPayload): { ivBytes: Uint8Array; ciphertextBytes: Uint8Array } {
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

interface IResolvedKeyringKey {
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
async function resolveKeyringKey(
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
	}
): Promise<IResolvedKeyringKey> {
	let resolved: any
	if (typeof keyProv === 'function') {
		resolved = await keyProv()
	} else {
		resolved = keyProv
	}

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

		// PBKDF2 or HKDF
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

		const derived = await CKeyManager.deriveKey(resolved, {
			kdf,
			salt,
			iterations,
			hash: 'SHA-256'
		})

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

/**
 * Re-encrypts an array of row objects in memory, selectively updating fields that
 * do not match targetKid and updating HMAC blind index columns if configured.
 *
 * @param rows - Array of database records or document objects
 * @param options - Re-encryption options including targetKid, keyring, and field configs
 * @returns Batch processing result detailing modified rows, patches, and metrics
 */
export async function reencryptBatch<TRow = any>(
	rows: TRow[],
	options: IReencryptBatchOptions<TRow>
): Promise<IReencryptBatchResult<TRow>> {
	if (!rows || rows.length === 0) {
		return {
			rows: [],
			scannedCount: 0,
			migratedCount: 0,
			skippedCount: 0,
			failedRows: []
		}
	}

	if (!options.targetKid) {
		throw new Error('[reencryptBatch] Target key identifier (targetKid) is required.')
	}
	if (!options.keyring) {
		throw new Error('[reencryptBatch] Keyring dictionary is required.')
	}

	const defaultKdf = options.kdf || 'pbkdf2'
	const defaultIterations = options.kdfIterations || 310_000

	// Key cache scoped to this batch execution
	const keyCache = new Map<string, CryptoKey>()
	const getKey = async (kid: string, envelope?: IEncryptedPayload): Promise<CryptoKey> => {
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

		let kdfContext: { salt?: string; kdf?: string; iter?: number } | undefined
		if (envelope) {
			if (isLegacyUnsalted) {
				kdfContext = { kdf: 'none' }
			} else {
				kdfContext = { salt: envelope.salt, kdf: envelope.kdf, iter: envelope.iter }
			}
		}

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
				allowInsecureKdf: options.allowInsecureKdf
			}
		)
		keyCache.set(cacheKey, resolved.key)
		return resolved.key
	}

	// Pre-resolve target key and KDF metadata (fail-fast if missing)
	const targetKeyProv = options.keyring[options.targetKid]
	if (!targetKeyProv) {
		throw new Error(`[reencryptBatch] ERR_REKEY_KEY_MISSING: Key '${options.targetKid}' was not found in keyring.`)
	}

	const targetResolved = await resolveKeyringKey(
		options.targetKid,
		targetKeyProv,
		undefined,
		defaultKdf,
		defaultIterations,
		options.kdfSalt,
		{
			maxAllowedIterations: options.maxAllowedIterations,
			strict: options.strict,
			allowInsecureKdf: options.allowInsecureKdf
		}
	)
	const targetKey = targetResolved.key
	const targetKdfMeta = targetResolved.kdfMeta

	const subtle = getSubtleCrypto()
	const getRowId: (r: TRow) => string | number = options.getRowId ?? extractDefaultRowId
	const effectiveOnRowError: 'abort' | 'skip' | 'record' = options.abortOnError === true
		? 'abort'
		: (options.abortOnError === false ? (options.onRowError ?? 'record') : (options.onRowError ?? 'abort'))

	const versionField = options.versionField ?? 'updatedAt'
	const getVersion = (r: any) => {
		if (r && typeof r === 'object') {
			if (r[versionField] !== undefined) return r[versionField]
			if (r.version !== undefined) return r.version
			if (r.updatedAt !== undefined) return r.updatedAt
			if (r._version !== undefined) return r._version
		}
		return undefined
	}

	const resultRows: Array<{
		row: TRow
		id: string | number
		needsUpdate: boolean
		patch: Partial<TRow>
		expectedVersion: any
		updatedFields: string[]
		skippedFields: string[]
	}> = []

	const failedRows: Array<{ id: any; field: string; error: Error | string }> = []
	let migratedCount = 0
	let skippedCount = 0
	let aborted = false

	for (const row of rows) {
		if (options.signal?.aborted) {
			aborted = true
			break
		}

		const rowId = getRowId(row)
		const expectedVersion = getVersion(row)
		if (expectedVersion === undefined) {
			if (options.strict) {
				const versionErr = new Error(`[reencryptBatch] Record "${rowId}" lacks required concurrency version field "${versionField}" under strict mode.`)
				if (options.abortOnError === true) {
					throw versionErr
				}
				failedRows.push({
					id: rowId,
					field: versionField,
					error: versionErr
				})
				skippedCount++
				resultRows.push({
					row,
					id: rowId,
					needsUpdate: false,
					patch: {},
					expectedVersion,
					updatedFields: [],
					skippedFields: [...options.encryptedFields]
				})
				continue
			} else {
				console.warn(
					`[reencryptBatch] WARNING: Record "${rowId}" has no concurrency version field ("${versionField}"). Optimistic concurrency (CAS) is skipped.`
				)
			}
		}

		const patch: any = {}
		const updatedFields: string[] = []
		const skippedFields: string[] = []

		const handleFieldError = (err: Error, fieldName: string): boolean => {
			if (effectiveOnRowError === 'skip' || effectiveOnRowError === 'record') {
				console.warn(err.message || err)
				failedRows.push({ id: rowId, field: fieldName, error: err })
				skippedFields.push(fieldName)
				return true
			}
			return false
		}

		let rowTargetKey = targetKey
		let rowTargetKdfMeta = targetKdfMeta
		let rowKeyResolved = false

		const getRowTargetKey = async () => {
			if (!rowKeyResolved) {
				if (options.perRowSalt && !options.kdfSalt && typeof targetKeyProv === 'string') {
					const perRowResolved = await resolveKeyringKey(
						options.targetKid,
						targetKeyProv,
						undefined,
						defaultKdf,
						defaultIterations,
						undefined,
						{
							maxAllowedIterations: options.maxAllowedIterations,
							strict: options.strict,
							allowInsecureKdf: options.allowInsecureKdf
						}
					)
					rowTargetKey = perRowResolved.key
					rowTargetKdfMeta = perRowResolved.kdfMeta
				}
				rowKeyResolved = true
			}
			return { targetKey: rowTargetKey, targetKdfMeta: rowTargetKdfMeta }
		}

		for (const field of options.encryptedFields) {
			const val = row && typeof row === 'object' ? (row as any)[field] : undefined

			let envelope: IEncryptedPayload
			let wasString = false

			if (isEncrypted(val)) {
				envelope = val as IEncryptedPayload
			} else if (typeof val === 'string' && val.includes('__encrypted')) {
				try {
					const parsed = JSON.parse(val)
					if (isEncrypted(parsed)) {
						envelope = parsed
						wasString = true
					} else {
						skippedFields.push(field)
						continue
					}
				} catch {
					skippedFields.push(field)
					continue
				}
			} else {
				skippedFields.push(field)
				continue
			}

			let decryptedBuffer: ArrayBuffer | undefined
			let aad: Uint8Array | undefined
			let ivBytes!: Uint8Array
			let ciphertextBytes!: Uint8Array

			// Check if already on targetKid (idempotency)
			if (envelope.kid === options.targetKid && !options.force) {
				if (options.strict) {
					// In strict mode, verify envelope integrity with targetKey
					// to prevent forged or corrupted targetKid records from bypassing validation.
					try {
						;({ ivBytes, ciphertextBytes } = decodeEnvelopeBytes(envelope))
						aad = resolveFieldAad(row, field, envelope, rowId, getRowId, options)
					} catch (err: any) {
						const decodeErr = new Error(
							`[reencryptBatch] ERR_REKEY_DECRYPT_FAILED: Envelope decoding failed for field '${field}' on row '${rowId}': ${err?.message || 'Malformed envelope'}`
						)
						;(decodeErr as any).code = 'ERR_REKEY_DECRYPT_FAILED'
						if (handleFieldError(decodeErr, field)) {
							continue
						}
						throw decodeErr
					}

					let verified = false
					try {
						const decryptParams: AesGcmParams = {
							name: 'AES-GCM',
							iv: ivBytes as BufferSource
						}
						if (aad && aad.byteLength > 0) {
							decryptParams.additionalData = aad as BufferSource
						}
						const verifiedBuffer = await subtle.decrypt(decryptParams, targetKey, ciphertextBytes as BufferSource)
						new Uint8Array(verifiedBuffer).fill(0)
						verified = true
					} catch {
						if (envelope.aad !== true && aad && aad.byteLength > 0) {
							try {
								const fallbackParams: AesGcmParams = {
									name: 'AES-GCM',
									iv: ivBytes as BufferSource
								}
								const verifiedBuffer = await subtle.decrypt(fallbackParams, targetKey, ciphertextBytes as BufferSource)
								new Uint8Array(verifiedBuffer).fill(0)
								verified = true
							} catch {
								verified = false
							}
						}
					}

					if (verified) {
						ivBytes.fill(0)
						ciphertextBytes.fill(0)
						skippedFields.push(field)
						continue
					}

					// Target verification failed: check if another key in keyring can decrypt this record (forged targetKid)
					let recoveredBuffer: ArrayBuffer | null = null
					for (const otherKid of Object.keys(options.keyring)) {
						if (otherKid === options.targetKid) continue
						try {
							const otherKey = await getKey(otherKid, envelope)
							const decryptParams: AesGcmParams = {
								name: 'AES-GCM',
								iv: ivBytes as BufferSource
							}
							if (aad && aad.byteLength > 0) {
								decryptParams.additionalData = aad as BufferSource
							}
							recoveredBuffer = await subtle.decrypt(decryptParams, otherKey, ciphertextBytes as BufferSource)
							break
						} catch {
							if (envelope.aad !== true && aad && aad.byteLength > 0) {
								try {
									const otherKey = await getKey(otherKid, envelope)
									const fallbackParams: AesGcmParams = {
										name: 'AES-GCM',
										iv: ivBytes as BufferSource
									}
									recoveredBuffer = await subtle.decrypt(fallbackParams, otherKey, ciphertextBytes as BufferSource)
									aad = undefined
									break
								} catch {
									// continue
								}
							}
						}
					}

					if (recoveredBuffer) {
						decryptedBuffer = recoveredBuffer
					} else {
						ivBytes.fill(0)
						ciphertextBytes.fill(0)
						const integrityErr = new Error(
							`[reencryptBatch] ERR_REKEY_INTEGRITY_FAILED: Envelope for field '${field}' on row '${rowId}' claims targetKid '${options.targetKid}', but envelope integrity verification failed.`
						)
						;(integrityErr as any).code = 'ERR_REKEY_INTEGRITY_FAILED'
						if (handleFieldError(integrityErr, field)) {
							continue
						}
						throw integrityErr
					}
				} else {
					skippedFields.push(field)
					continue
				}
			}

			if (!decryptedBuffer) {
				// Identify source key
				const sourceKid = envelope.kid || 'default'
				let sourceKey: CryptoKey
				try {
					sourceKey = await getKey(sourceKid, envelope)
				} catch (err: any) {
					if (handleFieldError(err, field)) {
						continue
					}
					throw err
				}

				// Resolve contextual AAD & decode source ciphertext
				try {
					aad = resolveFieldAad(row, field, envelope, rowId, getRowId, options)
					;({ ivBytes, ciphertextBytes } = decodeEnvelopeBytes(envelope))
				} catch (err: any) {
					const decodeErr = new Error(
						`[reencryptBatch] ERR_REKEY_DECRYPT_FAILED: Envelope decoding failed for field '${field}' on row '${rowId}': ${err?.message || 'Malformed envelope'}`
					)
					;(decodeErr as any).code = 'ERR_REKEY_DECRYPT_FAILED'
					if (handleFieldError(decodeErr, field)) {
						continue
					}
					throw decodeErr
				}

				const decryptParams: AesGcmParams = {
					name: 'AES-GCM',
					iv: ivBytes as BufferSource
				}
				if (aad && aad.byteLength > 0) {
					decryptParams.additionalData = aad as BufferSource
				}

				try {
					decryptedBuffer = await subtle.decrypt(decryptParams, sourceKey, ciphertextBytes as BufferSource)
				} catch (err: any) {
					// If envelope.aad !== true and decryption failed with field AAD, retry once with aad: undefined (for unbound legacy envelopes)
					let decrypted = false
					if (envelope.aad !== true && aad && aad.byteLength > 0) {
						try {
							const fallbackParams: AesGcmParams = {
								name: 'AES-GCM',
								iv: ivBytes as BufferSource
							}
							decryptedBuffer = await subtle.decrypt(fallbackParams, sourceKey, ciphertextBytes as BufferSource)
							aad = undefined
							decrypted = true
						} catch {
							// Fallback failed as well
						}
					}

					if (!decrypted) {
						const decryptErr = new Error(
							`[reencryptBatch] ERR_REKEY_DECRYPT_FAILED: Decryption of field '${field}' on row '${rowId}' with key '${sourceKid}' failed: ${err?.message || 'Authentication tag mismatch'}`
						)
						;(decryptErr as any).code = 'ERR_REKEY_DECRYPT_FAILED'
						ivBytes.fill(0)
						ciphertextBytes.fill(0)
						if (handleFieldError(decryptErr, field)) {
							continue
						}
						throw decryptErr
					}
				}
			}

			try {
				const { targetKey: currentTargetKey, targetKdfMeta: currentTargetKdfMeta } = await getRowTargetKey()

				// Re-encrypt with fresh 96-bit (12-byte) IV and currentTargetKey
				const newIv = CKeyManager.randomBytes(12)
				const encryptParams: AesGcmParams = {
					name: 'AES-GCM',
					iv: newIv as BufferSource
				}
				if (aad && aad.byteLength > 0) {
					encryptParams.additionalData = aad as BufferSource
				}

				const newCiphertextBuffer = await subtle.encrypt(
					encryptParams,
					currentTargetKey,
					decryptedBuffer as BufferSource
				)

				const newEnvelope: IEncryptedPayload = {
					__encrypted: true,
					ciphertext: CKeyManager.toBase64(newCiphertextBuffer),
					iv: CKeyManager.toBase64(newIv),
					alg: 'AES-GCM',
					kid: options.targetKid,
					...(currentTargetKdfMeta ? {
						salt: currentTargetKdfMeta.salt,
						kdf: currentTargetKdfMeta.kdf,
						...(currentTargetKdfMeta.iter ? { iter: currentTargetKdfMeta.iter } : {})
					} : {}),
					...(aad && aad.byteLength > 0 ? { aad: true } : {})
				}

				patch[field] = wasString ? JSON.stringify(newEnvelope) : newEnvelope
				updatedFields.push(field)

				// Update HMAC Blind Index & Trigram Search Tokens if configured for this field
				const blindKeyring = options.blindIndex?.keyring ?? options.blindIndexKeyring
				const isBidxField = Boolean(options.blindIndex?.fields?.includes(field))
				const trigramFields = options.trigramFields || options.blindIndex?.trigramFields || []
				const isTrigramField = trigramFields.includes(field)

				if (blindKeyring && (isBidxField || isTrigramField)) {
					const jsonStr = textDecoder.decode(decryptedBuffer)
					let plainVal: any
					try {
						plainVal = JSON.parse(jsonStr)
					} catch {
						plainVal = jsonStr
					}

					// Resolve shared normalization options
					const normalizeOpts: INormalizeOptions = {
						locale: options.blindIndex?.locale ?? options.normalizeOptions?.locale ?? options.locale,
						asciiFold: options.blindIndex?.asciiFold ?? options.normalizeOptions?.asciiFold ?? options.asciiFold,
						normalizer: options.blindIndex?.normalizer ?? options.normalizeOptions?.normalizer ?? options.normalizer
					}

					const tokenVersion = options.blindIndex?.version ?? options.tokenVersion
					const versionTag = options.blindIndex?.versionTag ?? options.versionTag

					if (isBidxField) {
						const bidxOpts = {
							...normalizeOpts,
							...(options.blindIndex?.domainSeparation ? { field, type: 'eq' as const } : {}),
							...(tokenVersion !== undefined ? { version: tokenVersion } : {}),
							...(versionTag !== undefined ? { versionTag } : {})
						}
						const writeToken = await CKeyManager.computeWriteBlindIndex(plainVal, blindKeyring, bidxOpts)
						const bidxCol = options.blindIndex?.columnMap?.[field] ?? `${field}_bidx`
						patch[bidxCol] = writeToken
						updatedFields.push(bidxCol)

						if (tokenVersion !== undefined) {
							const versionCol = options.blindIndex?.versionColumn
								?? options.blindIndex?.versionColumnMap?.[field]
								?? `${bidxCol}_version`
							patch[versionCol] = tokenVersion
							updatedFields.push(versionCol)
						}
					}

					if (isTrigramField) {
						const trigrams = extractTrigrams(plainVal, normalizeOpts)
						const triOpts = {
							...normalizeOpts,
							field,
							type: 'tri' as const,
							...(tokenVersion !== undefined ? { version: tokenVersion } : {}),
							...(versionTag !== undefined ? { versionTag } : {})
						}
						const triTokens = await Promise.all(
							trigrams.map(tri =>
								CKeyManager.computeWriteBlindIndex(tri, blindKeyring, triOpts)
							)
						)
						const triCol = options.blindIndex?.columnMap?.[`${field}_trigrams`]
							?? options.blindIndex?.columnMap?.[`${field}_tri`]
							?? (row && typeof row === 'object' && `${field}_tri` in (row as any) ? `${field}_tri` : `${field}_trigrams`)
						patch[triCol] = triTokens
						updatedFields.push(triCol)

						if (tokenVersion !== undefined) {
							const versionCol = options.blindIndex?.versionColumn
								?? options.blindIndex?.versionColumnMap?.[`${field}_trigrams`]
								?? `${triCol}_version`
							patch[versionCol] = tokenVersion
							updatedFields.push(versionCol)
						}
					}
				}
			} catch (err: any) {
				if (handleFieldError(err, field)) {
					continue
				}
				throw err
			} finally {
				// Best-effort memory zeroization of decrypted intermediate buffer
				if (decryptedBuffer) {
					new Uint8Array(decryptedBuffer).fill(0)
				}
				if (ivBytes) {
					ivBytes.fill(0)
				}
				if (ciphertextBytes) {
					ciphertextBytes.fill(0)
				}
			}
		}

		const needsUpdate = updatedFields.length > 0
		if (needsUpdate) {
			migratedCount++
		} else {
			skippedCount++
		}

		resultRows.push({
			row: needsUpdate ? { ...row, ...patch } : row,
			id: rowId,
			needsUpdate,
			patch,
			expectedVersion,
			updatedFields,
			skippedFields
		})
	}

	return {
		rows: resultRows,
		scannedCount: rows.length,
		migratedCount,
		skippedCount,
		failedRows,
		aborted
	}
}

/**
 * Universal storage-agnostic orchestrator for executing memory-bounded batch
 * re-encryption across database tables or remote datasets with optimistic concurrency.
 *
 * @param options - Dataset migration options including fetchBatch and updateRow adapters
 * @returns Final migration summary report with telemetry metrics
 */
export async function reencryptDataset<TRow = any>(
	options: IReencryptDatasetOptions<TRow>
): Promise<IMigrationSummary> {
	if (!options.fetchBatch) {
		throw new Error('[reencryptDataset] fetchBatch callback adapter is required.')
	}
	if (!options.updateRow && !options.dryRun) {
		throw new Error('[reencryptDataset] updateRow callback adapter is required when dryRun is false.')
	}

	const startTime = Date.now()
	const batchSize = options.batchSize ?? 100
	const maxRetries = options.maxRetries ?? 3
	let currentCursor = options.cursor
	let scannedRows = 0
	let migratedRows = 0
	let skippedRows = 0
	let conflictRows = 0
	const failedRows: Array<{ id: any; field: string; error: Error | string }> = []
	let completed = false

	const effectiveOnRowError: 'abort' | 'skip' | 'record' = options.abortOnError
		? 'abort'
		: (options.onRowError ?? 'record')

	const effectiveOptions: IReencryptBatchOptions<TRow> = {
		...options,
		onRowError: effectiveOnRowError,
		signal: undefined, // reencryptDataset coordinates cancellation at batch boundaries
		kdfSalt: options.perRowSalt
			? undefined
			: (options.kdfSalt ?? (typeof options.keyring?.[options.targetKid] === 'string'
				? CKeyManager.toBase64(CKeyManager.randomBytes(16))
				: undefined))
	}

	const getRowId: (r: TRow) => string | number = options.getRowId ?? extractDefaultRowId

	let aborted = false
	while (true) {
		// Cooperative cancellation check
		if (options.signal?.aborted) {
			aborted = true
			break
		}

		const batchData = await options.fetchBatch(currentCursor, batchSize)
		const rows = batchData?.rows ?? []

		if (rows.length === 0) {
			completed = true
			break
		}

		const batchResult = await reencryptBatch(rows, effectiveOptions)
		if (batchResult.failedRows?.length) {
			failedRows.push(...batchResult.failedRows)
		}

		for (const item of batchResult.rows) {
			scannedRows++

			if (!item.needsUpdate) {
				skippedRows++
				continue
			}

			// Dry run mode validates keys and re-encryption without invoking updateRow
			if (options.dryRun === true) {
				migratedRows++
				continue
			}

			// Commit row update via caller's persistence adapter
			const updateSuccess = await options.updateRow(item.id, item.patch, item.expectedVersion)

			if (updateSuccess) {
				migratedRows++
			} else {
				// Optimistic lock conflict: row was modified concurrently by another process
				let resolved = false

				if (options.refetchRow) {
					for (let attempt = 1; attempt <= maxRetries; attempt++) {
						const freshRow = await options.refetchRow(item.id)
						if (!freshRow) {
							break
						}

						const retryBatch = await reencryptBatch([freshRow], effectiveOptions)
						if (retryBatch.failedRows?.length) {
							failedRows.push(...retryBatch.failedRows)
						}
						const retryItem = retryBatch.rows[0]

						// Check if concurrent writer already migrated the field
						if (!retryItem.needsUpdate) {
							skippedRows++
							resolved = true
							break
						}

						const retrySuccess = await options.updateRow(
							retryItem.id,
							retryItem.patch,
							retryItem.expectedVersion
						)

						if (retrySuccess) {
							migratedRows++
							resolved = true
							break
						}
					}
				}

				if (!resolved) {
					conflictRows++
				}
			}
		}

		if (aborted) {
			break
		}

		// Update cursor for pagination
		if (batchData.nextCursor !== undefined) {
			currentCursor = batchData.nextCursor
		} else {
			const lastRow = rows[rows.length - 1]
			currentCursor = getRowId(lastRow)
		}

		// Emit progress telemetry & checkpointing
		if (options.onProgress) {
			const percentComplete = (batchData.totalCount && batchData.totalCount > 0)
				? Math.min(100, Math.round((scannedRows / batchData.totalCount) * 100))
				: undefined

			await options.onProgress({
				scannedRows,
				migratedRows,
				skippedRows,
				conflictRows,
				failedRows: failedRows.length,
				failedRowIds: Array.from(new Set(failedRows.map(f => f.id))),
				currentCursor,
				percentComplete,
				lastProcessedId: currentCursor,
				count: scannedRows,
				checkpoint: {
					lastProcessedId: currentCursor,
					count: scannedRows
				}
			})
		}

		// Check cancellation condition at batch boundary
		if (options.signal?.aborted) {
			aborted = true
			break
		}

		// Check pagination termination condition
		if (batchData.nextCursor === undefined || rows.length < batchSize) {
			completed = true
			break
		}
	}

	return {
		success: !aborted && conflictRows === 0 && failedRows.length === 0,
		scannedRows,
		migratedRows,
		skippedRows,
		conflictRows,
		lastProcessedCursor: currentCursor,
		completed: !aborted && completed,
		durationMs: Date.now() - startTime,
		failedRows,
		failedRowIds: Array.from(new Set(failedRows.map(f => f.id))),
		aborted
	}
}
