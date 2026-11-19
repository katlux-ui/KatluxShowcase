import { CKeyManager } from '../CKeyManager'
import { isEncrypted } from '../index'
import { extractTrigrams } from '../CSearchIndex'
import { textDecoder } from '../cryptoUtils'
import { computeBlindIndexSchemeId } from '../keyManager/keySignatures'
import type { INormalizeOptions } from '../../utils/normalization'
import type { IBlindIndexOptions, IEncryptedPayload, IReencryptBatchOptions } from '../types'
import {
	decodeEnvelopeBytes,
	resolveFieldAad
} from './reencryptKeyring'

export interface IRowTargetKeyContext {
	targetKey: CryptoKey
	targetKdfMeta?: {
		salt: string
		kdf: string
		iter?: number
	}
}

export interface IFieldReencryptContext<TRow> {
	row: TRow
	rowId: string | number
	field: string
	options: IReencryptBatchOptions<TRow>
	subtle: SubtleCrypto
	targetKey: CryptoKey
	getKey: (kid: string, envelope?: IEncryptedPayload) => Promise<CryptoKey>
	getRowId: (r: TRow) => string | number
	getRowTargetKey: () => Promise<IRowTargetKeyContext>
	handleFieldError: (err: Error, fieldName: string) => boolean
	patch: Record<string, any>
	updatedFields: string[]
	skippedFields: string[]
}

async function decryptWithOptionalAadFallback(
	subtle: SubtleCrypto,
	key: CryptoKey,
	ivBytes: Uint8Array,
	ciphertextBytes: Uint8Array,
	aad: Uint8Array | undefined,
	envelopeAadFlag: boolean | undefined,
	allowUnboundAadFallback: boolean = false
): Promise<{ buffer: ArrayBuffer; usedAad: Uint8Array | undefined }> {
	const decryptParams: AesGcmParams = {
		name: 'AES-GCM',
		iv: ivBytes as BufferSource
	}
	if (aad && aad.byteLength > 0) {
		decryptParams.additionalData = aad as BufferSource
	}

	try {
		const buffer = await subtle.decrypt(decryptParams, key, ciphertextBytes as BufferSource)
		return { buffer, usedAad: aad }
	} catch (primaryErr) {
		if (allowUnboundAadFallback && envelopeAadFlag !== true && aad && aad.byteLength > 0) {
			const fallbackParams: AesGcmParams = {
				name: 'AES-GCM',
				iv: ivBytes as BufferSource
			}
			const buffer = await subtle.decrypt(fallbackParams, key, ciphertextBytes as BufferSource)
			return { buffer, usedAad: undefined }
		}
		throw primaryErr
	}
}

function resolveFieldBlindIndexMeta<TRow>(
	row: TRow,
	field: string,
	options: IReencryptBatchOptions<TRow>
) {
	const blindKeyring = options.blindIndex?.keyring ?? options.blindIndexKeyring
	const isBidxField = Boolean(options.blindIndex?.fields?.includes(field))
	const trigramFields = options.trigramFields || options.blindIndex?.trigramFields || []
	const isTrigramField = trigramFields.includes(field)

	const normalizeOpts: INormalizeOptions = {
		locale: options.blindIndex?.locale ?? options.normalizeOptions?.locale ?? options.locale,
		asciiFold: options.blindIndex?.asciiFold ?? options.normalizeOptions?.asciiFold ?? options.asciiFold,
		normalizer: options.blindIndex?.normalizer ?? options.normalizeOptions?.normalizer ?? options.normalizer,
		normalizerId: options.blindIndex?.normalizerId ?? options.normalizeOptions?.normalizerId ?? options.normalizerId
	}

	const tokenVersion = options.blindIndex?.version ?? options.tokenVersion
	const versionTag = options.blindIndex?.versionTag ?? options.versionTag
	const useLegacyUnscoped = Boolean(options.blindIndex?.legacyUnscopedTokens ?? options.legacyUnscopedTokens)
	const persistScheme = Boolean(
		options.blindIndex?.persistScheme ??
		options.persistTokenScheme ??
		options.blindIndex?.schemeColumn ??
		options.blindIndex?.schemeColumnMap
	)

	const bidxCol = options.blindIndex?.columnMap?.[field] ?? `${field}_bidx`
	const bidxVersionCol = options.blindIndex?.versionColumn
		?? options.blindIndex?.versionColumnMap?.[field]
		?? `${bidxCol}_version`
	const bidxSchemeCol = options.blindIndex?.schemeColumn
		?? options.blindIndex?.schemeColumnMap?.[field]
		?? `${bidxCol}_scheme`

	const triCol = options.blindIndex?.columnMap?.[`${field}_trigrams`]
		?? options.blindIndex?.columnMap?.[`${field}_tri`]
		?? (row && typeof row === 'object' && `${field}_tri` in (row as any) ? `${field}_tri` : `${field}_trigrams`)
	const triVersionCol = options.blindIndex?.versionColumn
		?? options.blindIndex?.versionColumnMap?.[`${field}_trigrams`]
		?? `${triCol}_version`
	const triSchemeCol = options.blindIndex?.schemeColumn
		?? options.blindIndex?.schemeColumnMap?.[`${field}_trigrams`]
		?? `${triCol}_scheme`

	const expectedSchemeId = computeBlindIndexSchemeId({
		...normalizeOpts,
		legacyUnscopedTokens: useLegacyUnscoped
	})
	const expectedTriSchemeId = computeBlindIndexSchemeId({
		...normalizeOpts,
		legacyUnscopedTokens: false
	})

	const expectedTagPrefix = versionTag
		? `${typeof versionTag === 'string' ? versionTag : (tokenVersion !== undefined && tokenVersion !== '' ? String(tokenVersion) : 'v1')}:`
		: undefined

	return {
		blindKeyring,
		isBidxField,
		isTrigramField,
		normalizeOpts,
		tokenVersion,
		versionTag,
		useLegacyUnscoped,
		persistScheme,
		bidxCol,
		bidxVersionCol,
		bidxSchemeCol,
		triCol,
		triVersionCol,
		triSchemeCol,
		expectedSchemeId,
		expectedTriSchemeId,
		expectedTagPrefix
	}
}

/**
 * Determines whether a row's persisted blind-index or trigram tokens for `field` are stale
 * relative to `tokenVersion`, `versionTag`, `schemeId`, or `staleTokenVersions`.
 */
export function isFieldBlindIndexStale<TRow>(
	row: TRow,
	field: string,
	options: IReencryptBatchOptions<TRow>
): boolean {
	if (options.reindexStaleTokens === false) return false
	const meta = resolveFieldBlindIndexMeta(row, field, options)
	if (!meta.blindKeyring || (!meta.isBidxField && !meta.isTrigramField)) return false

	const rowObj = (row && typeof row === 'object') ? (row as Record<string, any>) : undefined

	if (Array.isArray(options.staleTokenVersions)) {
		const matchesStaleVersion = (persistedVal: any): boolean => {
			const normPersisted = persistedVal === null ? undefined : persistedVal
			return options.staleTokenVersions!.some(target => {
				const normTarget = target === null ? undefined : target
				if (normTarget === 'unversioned' && normPersisted === undefined) return true
				return normPersisted === normTarget
			})
		}
		if (meta.isBidxField && matchesStaleVersion(rowObj?.[meta.bidxVersionCol])) return true
		if (meta.isTrigramField && matchesStaleVersion(rowObj?.[meta.triVersionCol])) return true
		return false
	}

	const hasAutomaticTracking = Boolean(
		meta.tokenVersion !== undefined ||
		meta.versionTag !== undefined ||
		meta.persistScheme ||
		options.reindexStaleTokens === true
	)
	if (!hasAutomaticTracking) return false

	if (meta.isBidxField) {
		if (meta.tokenVersion !== undefined && rowObj?.[meta.bidxVersionCol] !== meta.tokenVersion) return true
		if (meta.expectedTagPrefix && (typeof rowObj?.[meta.bidxCol] !== 'string' || !rowObj[meta.bidxCol].startsWith(meta.expectedTagPrefix))) return true
		if (meta.persistScheme && rowObj?.[meta.bidxSchemeCol] !== meta.expectedSchemeId) return true
		if (options.reindexStaleTokens === true && (rowObj?.[meta.bidxCol] === undefined || rowObj?.[meta.bidxCol] === null || rowObj?.[meta.bidxCol] === '')) return true
	}

	if (meta.isTrigramField) {
		if (meta.tokenVersion !== undefined && rowObj?.[meta.triVersionCol] !== meta.tokenVersion) return true
		if (meta.expectedTagPrefix) {
			const triVal = rowObj?.[meta.triCol]
			if (!Array.isArray(triVal) || (triVal.length > 0 && (typeof triVal[0] !== 'string' || !triVal[0].startsWith(meta.expectedTagPrefix)))) {
				return true
			}
		}
		if (meta.persistScheme && rowObj?.[meta.triSchemeCol] !== meta.expectedTriSchemeId) return true
		if (options.reindexStaleTokens === true && (!Array.isArray(rowObj?.[meta.triCol]) || rowObj[meta.triCol].length === 0)) return true
	}

	return false
}

async function updateFieldBlindIndexes<TRow>(
	row: TRow,
	field: string,
	decryptedBuffer: ArrayBuffer,
	options: IReencryptBatchOptions<TRow>,
	patch: Record<string, any>,
	updatedFields: string[]
): Promise<void> {
	const meta = resolveFieldBlindIndexMeta(row, field, options)
	if (!meta.blindKeyring || (!meta.isBidxField && !meta.isTrigramField)) return

	const jsonStr = textDecoder.decode(decryptedBuffer)
	let plainVal: any
	try {
		plainVal = JSON.parse(jsonStr)
	} catch {
		plainVal = jsonStr
	}

	const pushUpdated = (col: string) => {
		if (!updatedFields.includes(col)) updatedFields.push(col)
	}

	if (meta.isBidxField) {
		const bidxOpts: IBlindIndexOptions = {
			...meta.normalizeOpts,
			...(meta.useLegacyUnscoped ? {} : { field, type: 'eq' as const }),
			...(meta.tokenVersion !== undefined ? { version: meta.tokenVersion } : {}),
			...(meta.versionTag !== undefined ? { versionTag: meta.versionTag } : {})
		}
		const writeToken = await CKeyManager.computeWriteBlindIndex(plainVal, meta.blindKeyring, bidxOpts)
		patch[meta.bidxCol] = writeToken
		pushUpdated(meta.bidxCol)

		if (meta.tokenVersion !== undefined) {
			patch[meta.bidxVersionCol] = meta.tokenVersion
			pushUpdated(meta.bidxVersionCol)
		}
		if (meta.persistScheme) {
			patch[meta.bidxSchemeCol] = meta.expectedSchemeId
			pushUpdated(meta.bidxSchemeCol)
		}
	}

	if (meta.isTrigramField) {
		const trigrams = extractTrigrams(plainVal, meta.normalizeOpts)
		const triOpts: IBlindIndexOptions = {
			...meta.normalizeOpts,
			field,
			type: 'tri' as const,
			...(meta.tokenVersion !== undefined ? { version: meta.tokenVersion } : {}),
			...(meta.versionTag !== undefined ? { versionTag: meta.versionTag } : {})
		}
		const triTokens = await Promise.all(
			trigrams.map(tri => CKeyManager.computeWriteBlindIndex(tri, meta.blindKeyring!, triOpts))
		)
		patch[meta.triCol] = triTokens
		pushUpdated(meta.triCol)

		if (meta.tokenVersion !== undefined) {
			patch[meta.triVersionCol] = meta.tokenVersion
			pushUpdated(meta.triVersionCol)
		}
		if (meta.persistScheme) {
			patch[meta.triSchemeCol] = meta.expectedTriSchemeId
			pushUpdated(meta.triSchemeCol)
		}
	}
}

/**
 * Extracts, verifies/decrypts, re-encrypts, and updates blind indexes for one encrypted field on a row.
 */
export async function processRowFieldReencryption<TRow>(ctx: IFieldReencryptContext<TRow>): Promise<void> {
	const {
		row, rowId, field, options, subtle, targetKey,
		getKey, getRowId, getRowTargetKey, handleFieldError,
		patch, updatedFields, skippedFields
	} = ctx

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
				return
			}
		} catch {
			skippedFields.push(field)
			return
		}
	} else {
		skippedFields.push(field)
		return
	}

	const allowUnboundAadFallback = !options.strict && Boolean(options.allowUnboundAadFallback)
	let decryptedBuffer: ArrayBuffer | undefined
	let aad: Uint8Array | undefined
	let ivBytes!: Uint8Array
	let ciphertextBytes!: Uint8Array

	// Check if already on targetKid (idempotency & optional stale blind-index re-indexing)
	if (envelope.kid === options.targetKid && !options.force) {
		const reindexStale = isFieldBlindIndexStale(row, field, options)

		if (!options.strict && !reindexStale) {
			skippedFields.push(field)
			return
		}

		// Verify envelope integrity / decrypt for stale blind-index re-indexing
		try {
			;({ ivBytes, ciphertextBytes } = decodeEnvelopeBytes(envelope))
			aad = resolveFieldAad(row, field, envelope, rowId, getRowId, options)
		} catch (err: any) {
			const decodeErr = new Error(
				`[reencryptBatch] ERR_REKEY_DECRYPT_FAILED: Envelope decoding failed for field '${field}' on row '${rowId}': ${err?.message || 'Malformed envelope'}`
			)
			;(decodeErr as any).code = 'ERR_REKEY_DECRYPT_FAILED'
			if (handleFieldError(decodeErr, field)) return
			throw decodeErr
		}

		let verifyKey = targetKey
		if (envelope.salt) {
			try {
				verifyKey = await getKey(options.targetKid, envelope)
			} catch (err: any) {
				ivBytes.fill(0)
				ciphertextBytes.fill(0)
				if (handleFieldError(err, field)) return
				throw err
			}
		}

		let verifiedBuffer: ArrayBuffer | null = null
		let primaryVerifyErr: any
		try {
			const res = await decryptWithOptionalAadFallback(
				subtle, verifyKey, ivBytes, ciphertextBytes, aad, envelope.aad, allowUnboundAadFallback
			)
			verifiedBuffer = res.buffer
		} catch (err: any) {
			primaryVerifyErr = err
			verifiedBuffer = null
		}

		if (verifiedBuffer) {
			try {
				if (reindexStale) {
					await updateFieldBlindIndexes(row, field, verifiedBuffer, options, patch, updatedFields)
					if (!updatedFields.includes(field)) {
						skippedFields.push(field)
					}
				} else {
					skippedFields.push(field)
				}
			} catch (err: any) {
				if (handleFieldError(err, field)) return
				throw err
			} finally {
				new Uint8Array(verifiedBuffer).fill(0)
				ivBytes.fill(0)
				ciphertextBytes.fill(0)
			}
			return
		}

		if (!options.strict) {
			const decryptErr = new Error(
				`[reencryptBatch] ERR_REKEY_DECRYPT_FAILED: Decryption of field '${field}' on row '${rowId}' with key '${options.targetKid}' failed: ${primaryVerifyErr?.message || 'Authentication tag mismatch'}`
			)
			;(decryptErr as any).code = 'ERR_REKEY_DECRYPT_FAILED'
			ivBytes.fill(0)
			ciphertextBytes.fill(0)
			if (handleFieldError(decryptErr, field)) return
			throw decryptErr
		}

		// Target verification failed: check if another key in keyring can decrypt this record (forged targetKid)
		let recoveredBuffer: ArrayBuffer | null = null
		for (const otherKid of Object.keys(options.keyring)) {
			if (otherKid === options.targetKid) continue
			try {
				const otherKey = await getKey(otherKid, envelope)
				const res = await decryptWithOptionalAadFallback(
					subtle, otherKey, ivBytes, ciphertextBytes, aad, envelope.aad, allowUnboundAadFallback
				)
				recoveredBuffer = res.buffer
				aad = res.usedAad
				break
			} catch {
				// continue trying remaining keyring entries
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
			if (handleFieldError(integrityErr, field)) return
			throw integrityErr
		}
	}

	if (!decryptedBuffer) {
		const sourceKid = envelope.kid || 'default'
		let sourceKey: CryptoKey
		try {
			sourceKey = await getKey(sourceKid, envelope)
		} catch (err: any) {
			if (handleFieldError(err, field)) return
			throw err
		}

		try {
			aad = resolveFieldAad(row, field, envelope, rowId, getRowId, options)
			;({ ivBytes, ciphertextBytes } = decodeEnvelopeBytes(envelope))
		} catch (err: any) {
			const decodeErr = new Error(
				`[reencryptBatch] ERR_REKEY_DECRYPT_FAILED: Envelope decoding failed for field '${field}' on row '${rowId}': ${err?.message || 'Malformed envelope'}`
			)
			;(decodeErr as any).code = 'ERR_REKEY_DECRYPT_FAILED'
			if (handleFieldError(decodeErr, field)) return
			throw decodeErr
		}

		try {
			const res = await decryptWithOptionalAadFallback(
				subtle, sourceKey, ivBytes, ciphertextBytes, aad, envelope.aad, allowUnboundAadFallback
			)
			decryptedBuffer = res.buffer
			aad = res.usedAad
		} catch (err: any) {
			const decryptErr = new Error(
				`[reencryptBatch] ERR_REKEY_DECRYPT_FAILED: Decryption of field '${field}' on row '${rowId}' with key '${sourceKid}' failed: ${err?.message || 'Authentication tag mismatch'}`
			)
			;(decryptErr as any).code = 'ERR_REKEY_DECRYPT_FAILED'
			ivBytes.fill(0)
			ciphertextBytes.fill(0)
			if (handleFieldError(decryptErr, field)) return
			throw decryptErr
		}
	}

	try {
		const { targetKey: currentTargetKey, targetKdfMeta: currentTargetKdfMeta } = await getRowTargetKey()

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

		await updateFieldBlindIndexes(row, field, decryptedBuffer, options, patch, updatedFields)
	} catch (err: any) {
		if (handleFieldError(err, field)) return
		throw err
	} finally {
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

