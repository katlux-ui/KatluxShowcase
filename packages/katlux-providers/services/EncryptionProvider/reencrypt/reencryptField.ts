import { CKeyManager } from '../CKeyManager'
import { isEncrypted } from '../index'
import { extractTrigrams } from '../CSearchIndex'
import { textDecoder } from '../cryptoUtils'
import type { INormalizeOptions } from '../../utils/normalization'
import type { IEncryptedPayload, IReencryptBatchOptions } from '../types'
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
	envelopeAadFlag: boolean | undefined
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
		if (envelopeAadFlag !== true && aad && aad.byteLength > 0) {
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

async function updateFieldBlindIndexes<TRow>(
	row: TRow,
	field: string,
	decryptedBuffer: ArrayBuffer,
	options: IReencryptBatchOptions<TRow>,
	patch: Record<string, any>,
	updatedFields: string[]
): Promise<void> {
	const blindKeyring = options.blindIndex?.keyring ?? options.blindIndexKeyring
	const isBidxField = Boolean(options.blindIndex?.fields?.includes(field))
	const trigramFields = options.trigramFields || options.blindIndex?.trigramFields || []
	const isTrigramField = trigramFields.includes(field)

	if (!blindKeyring || (!isBidxField && !isTrigramField)) return

	const jsonStr = textDecoder.decode(decryptedBuffer)
	let plainVal: any
	try {
		plainVal = JSON.parse(jsonStr)
	} catch {
		plainVal = jsonStr
	}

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
			trigrams.map(tri => CKeyManager.computeWriteBlindIndex(tri, blindKeyring, triOpts))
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

	let decryptedBuffer: ArrayBuffer | undefined
	let aad: Uint8Array | undefined
	let ivBytes!: Uint8Array
	let ciphertextBytes!: Uint8Array

	// Check if already on targetKid (idempotency)
	if (envelope.kid === options.targetKid && !options.force) {
		if (!options.strict) {
			skippedFields.push(field)
			return
		}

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
			if (handleFieldError(decodeErr, field)) return
			throw decodeErr
		}

		let verified = false
		try {
			const { buffer: verifiedBuffer } = await decryptWithOptionalAadFallback(
				subtle, targetKey, ivBytes, ciphertextBytes, aad, envelope.aad
			)
			new Uint8Array(verifiedBuffer).fill(0)
			verified = true
		} catch {
			verified = false
		}

		if (verified) {
			ivBytes.fill(0)
			ciphertextBytes.fill(0)
			skippedFields.push(field)
			return
		}

		// Target verification failed: check if another key in keyring can decrypt this record (forged targetKid)
		let recoveredBuffer: ArrayBuffer | null = null
		for (const otherKid of Object.keys(options.keyring)) {
			if (otherKid === options.targetKid) continue
			try {
				const otherKey = await getKey(otherKid, envelope)
				const res = await decryptWithOptionalAadFallback(
					subtle, otherKey, ivBytes, ciphertextBytes, aad, envelope.aad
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
				subtle, sourceKey, ivBytes, ciphertextBytes, aad, envelope.aad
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

