import { CKeyManager } from '../CKeyManager'
import { AEncryptionProvider } from '../AEncryptionProvider'
import { extractTrigrams } from '../CSearchIndex'
import { textDecoder, getKeyringKids } from '../cryptoUtils'
import { computeBlindIndexSchemeId } from '../keyManager/keySignatures'
import type { INormalizeOptions } from '../../utils/normalization'
import type { IBlindIndexOptions, IEncryptedPayload, IReencryptBatchOptions } from '../types'
import {
	decodeEnvelopeBytes,
	resolveFieldAadBinding
} from './reencryptKeyring'

interface ICodedError extends Error {
	code?: string
}

function createCodedError(message: string, code: string): ICodedError {
	const err: ICodedError = new Error(message)
	err.code = code
	return err
}

function toError(err: unknown): Error {
	return err instanceof Error ? err : new Error(String(err))
}

function toErrorMessage(err: unknown): string {
	return err instanceof Error ? err.message : String(err)
}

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
	patch: Record<string, unknown>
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

function isValidTokenVersion(version: unknown): version is string | number {
	if (typeof version === 'number') {
		return Number.isFinite(version)
	}
	if (typeof version === 'string') {
		const trimmed = version.trim()
		return trimmed.length > 0 && trimmed.toLowerCase() !== 'unversioned' && !trimmed.includes(':')
	}
	return false
}

/**
 * Validates that explicit, non-conflicting token versioning is configured whenever
 * blind-index or trigram re-indexing is enabled on `reencryptBatch` / `reencryptDataset`.
 *
 * Throws:
 * - `ERR_REINDEX_TOKEN_VERSION_REQUIRED` when `tokenVersion` / `blindIndex.version` is missing or invalid.
 * - `ERR_REINDEX_VERSION_CONFLICT` when `tokenVersion` conflicts with `blindIndex.version`, `staleTokenVersions`, or an invalid `versionTag`.
 */
export function validateReindexTokenVersioning<TRow>(options: IReencryptBatchOptions<TRow>): void {
	const blindKeyring = options.blindIndex?.keyring ?? options.blindIndexKeyring
	const bidxFields = options.blindIndex?.fields ?? []
	const triFields = options.trigramFields ?? options.blindIndex?.trigramFields ?? []
	const hasBlindIndexReindexing = Boolean(blindKeyring) && (bidxFields.length > 0 || triFields.length > 0)
	if (!hasBlindIndexReindexing) return

	const nestedVersion = options.blindIndex?.version
	const topVersion = options.tokenVersion
	if (nestedVersion !== undefined && topVersion !== undefined && String(nestedVersion) !== String(topVersion)) {
		throw createCodedError(
			`[reencryptBatch] ERR_REINDEX_VERSION_CONFLICT: Conflicting token versions specified: blindIndex.version ("${nestedVersion}") does not match tokenVersion ("${topVersion}").`,
			'ERR_REINDEX_VERSION_CONFLICT'
		)
	}

	const effectiveVersion = nestedVersion ?? topVersion
	if (!isValidTokenVersion(effectiveVersion)) {
		throw createCodedError(
			'[reencryptBatch] ERR_REINDEX_TOKEN_VERSION_REQUIRED: Explicit non-empty tokenVersion (or blindIndex.version) is required when re-indexing blind-index or trigram fields (cannot be omitted, empty, "unversioned", non-finite, or contain ":").',
			'ERR_REINDEX_TOKEN_VERSION_REQUIRED'
		)
	}

	const rawTag = options.blindIndex?.versionTag ?? options.versionTag
	if (typeof rawTag === 'string') {
		const trimmedTag = rawTag.trim()
		if (!trimmedTag || trimmedTag.toLowerCase() === 'unversioned' || trimmedTag.includes(':')) {
			throw createCodedError(
				`[reencryptBatch] ERR_REINDEX_VERSION_CONFLICT: Invalid versionTag "${rawTag}". Must be a non-empty string without ":" and not "unversioned".`,
				'ERR_REINDEX_VERSION_CONFLICT'
			)
		}
	}

	if (Array.isArray(options.staleTokenVersions)) {
		const targetNorm = String(effectiveVersion)
		const collidesWithStale = options.staleTokenVersions.some(
			v => v !== null && v !== undefined && String(v) === targetNorm
		)
		if (collidesWithStale) {
			throw createCodedError(
				`[reencryptBatch] ERR_REINDEX_VERSION_CONFLICT: Target tokenVersion "${effectiveVersion}" cannot also appear in staleTokenVersions. Advance to a new tokenVersion to transition stale tokens safely.`,
				'ERR_REINDEX_VERSION_CONFLICT'
			)
		}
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
	const allowSameVersionReindex = Boolean(
		options.blindIndex?.allowSameVersionReindex ?? options.allowSameVersionReindex
	)
	const explicitPersistScheme = options.blindIndex?.persistScheme ?? options.persistTokenScheme
	const persistScheme = explicitPersistScheme !== undefined
		? Boolean(explicitPersistScheme)
		: true

	const bidxCol = options.blindIndex?.columnMap?.[field] ?? `${field}_bidx`
	const bidxVersionCol = options.blindIndex?.versionColumn
		?? options.blindIndex?.versionColumnMap?.[field]
		?? `${bidxCol}_version`
	const bidxSchemeCol = options.blindIndex?.schemeColumn
		?? options.blindIndex?.schemeColumnMap?.[field]
		?? `${bidxCol}_scheme`

	const triCol = options.blindIndex?.columnMap?.[`${field}_trigrams`]
		?? options.blindIndex?.columnMap?.[`${field}_tri`]
		?? (row && typeof row === 'object' && `${field}_tri` in row ? `${field}_tri` : `${field}_trigrams`)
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
		allowSameVersionReindex,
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

function assertFieldVersionBumpOnSchemeChange(
	rowObj: Record<string, unknown> | undefined,
	field: string,
	meta: ReturnType<typeof resolveFieldBlindIndexMeta>
): void {
	if (!rowObj || meta.allowSameVersionReindex || meta.tokenVersion === undefined) return
	const targetVersionStr = String(meta.tokenVersion)

	if (meta.isBidxField) {
		const persistedScheme = rowObj[meta.bidxSchemeCol]
		const persistedVersion = rowObj[meta.bidxVersionCol]
		if (
			typeof persistedScheme === 'string' &&
			persistedScheme.length > 0 &&
			persistedScheme !== meta.expectedSchemeId &&
			persistedVersion !== undefined &&
			persistedVersion !== null &&
			String(persistedVersion) === targetVersionStr
		) {
			throw createCodedError(
				`[reencryptBatch] ERR_REINDEX_VERSION_BUMP_REQUIRED: Blind-index scheme for field "${field}" changed from "${persistedScheme}" to "${meta.expectedSchemeId}" while tokenVersion remained "${meta.tokenVersion}". Bump tokenVersion (and add "${persistedVersion}" to previousVersions during rolling migration) or set allowSameVersionReindex: true for intentional in-place repair.`,
				'ERR_REINDEX_VERSION_BUMP_REQUIRED'
			)
		}
	}

	if (meta.isTrigramField) {
		const persistedScheme = rowObj[meta.triSchemeCol]
		const persistedVersion = rowObj[meta.triVersionCol]
		if (
			typeof persistedScheme === 'string' &&
			persistedScheme.length > 0 &&
			persistedScheme !== meta.expectedTriSchemeId &&
			persistedVersion !== undefined &&
			persistedVersion !== null &&
			String(persistedVersion) === targetVersionStr
		) {
			throw createCodedError(
				`[reencryptBatch] ERR_REINDEX_VERSION_BUMP_REQUIRED: Trigram scheme for field "${field}" changed from "${persistedScheme}" to "${meta.expectedTriSchemeId}" while tokenVersion remained "${meta.tokenVersion}". Bump tokenVersion (and add "${persistedVersion}" to previousVersions during rolling migration) or set allowSameVersionReindex: true for intentional in-place repair.`,
				'ERR_REINDEX_VERSION_BUMP_REQUIRED'
			)
		}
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

	const rowObj = (row && typeof row === 'object') ? (row as Record<string, unknown>) : undefined

	if (Array.isArray(options.staleTokenVersions)) {
		const matchesStaleVersion = (persistedVal: unknown): boolean => {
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

	const persistedBidxScheme = rowObj?.[meta.bidxSchemeCol]
	const persistedTriScheme = rowObj?.[meta.triSchemeCol]
	const hasPersistedScheme =
		(meta.isBidxField && typeof persistedBidxScheme === 'string' && persistedBidxScheme.length > 0) ||
		(meta.isTrigramField && typeof persistedTriScheme === 'string' && persistedTriScheme.length > 0)

	const hasAutomaticTracking = Boolean(
		meta.tokenVersion !== undefined ||
		meta.versionTag !== undefined ||
		meta.persistScheme ||
		hasPersistedScheme ||
		options.reindexStaleTokens === true
	)
	if (!hasAutomaticTracking) return false

	if (meta.isBidxField) {
		const bidxVal = rowObj?.[meta.bidxCol]
		if (meta.tokenVersion !== undefined && rowObj?.[meta.bidxVersionCol] !== meta.tokenVersion) return true
		if (meta.expectedTagPrefix && (typeof bidxVal !== 'string' || !bidxVal.startsWith(meta.expectedTagPrefix))) return true
		if ((meta.persistScheme || typeof persistedBidxScheme === 'string') && persistedBidxScheme !== meta.expectedSchemeId) return true
		if (options.reindexStaleTokens === true && (bidxVal === undefined || bidxVal === null || bidxVal === '')) return true
	}

	if (meta.isTrigramField) {
		const triVal = rowObj?.[meta.triCol]
		if (meta.tokenVersion !== undefined && rowObj?.[meta.triVersionCol] !== meta.tokenVersion) return true
		if (meta.expectedTagPrefix) {
			if (!Array.isArray(triVal) || (triVal.length > 0 && (typeof triVal[0] !== 'string' || !triVal[0].startsWith(meta.expectedTagPrefix)))) {
				return true
			}
		}
		if ((meta.persistScheme || typeof persistedTriScheme === 'string') && persistedTriScheme !== meta.expectedTriSchemeId) return true
		if (options.reindexStaleTokens === true && (!Array.isArray(triVal) || triVal.length === 0)) return true
	}

	return false
}

async function updateFieldBlindIndexes<TRow>(
	row: TRow,
	field: string,
	decryptedBuffer: ArrayBuffer,
	options: IReencryptBatchOptions<TRow>,
	patch: Record<string, unknown>,
	updatedFields: string[]
): Promise<void> {
	const meta = resolveFieldBlindIndexMeta(row, field, options)
	if (!meta.blindKeyring || (!meta.isBidxField && !meta.isTrigramField)) return

	const rowObj = (row && typeof row === 'object') ? (row as Record<string, unknown>) : undefined
	assertFieldVersionBumpOnSchemeChange(rowObj, field, meta)

	const jsonStr = textDecoder.decode(decryptedBuffer)
	let plainVal: unknown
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
		const writeToken = (plainVal === null || plainVal === undefined)
			? null
			: await CKeyManager.computeWriteBlindIndex(plainVal, meta.blindKeyring, bidxOpts)
		patch[meta.bidxCol] = writeToken
		pushUpdated(meta.bidxCol)

		if (meta.tokenVersion !== undefined) {
			patch[meta.bidxVersionCol] = meta.tokenVersion
			pushUpdated(meta.bidxVersionCol)
		}
		if (meta.persistScheme || typeof rowObj?.[meta.bidxSchemeCol] === 'string') {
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
		if (meta.persistScheme || typeof rowObj?.[meta.triSchemeCol] === 'string') {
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

	const val = row && typeof row === 'object' ? (row as Record<string, unknown>)[field] : undefined

	let envelope: IEncryptedPayload
	let wasString = false

	if (AEncryptionProvider.isEncrypted(val)) {
		envelope = val as IEncryptedPayload
	} else if (typeof val === 'string' && val.includes('__encrypted')) {
		try {
			const parsed = JSON.parse(val)
			if (AEncryptionProvider.isEncrypted(parsed)) {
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
	let decryptAad: Uint8Array | undefined
	let targetAad!: Uint8Array
	let allowUnboundAadFallback: boolean
	let ivBytes!: Uint8Array
	let ciphertextBytes!: Uint8Array

	// Check if already on targetKid (idempotency & optional stale blind-index re-indexing)
	if (envelope.kid === options.targetKid && !options.force) {
		const reindexStale = isFieldBlindIndexStale(row, field, options)
		const verifyTargetKid = options.verifyTargetKid !== false

		if (!verifyTargetKid && !options.strict && !reindexStale && envelope.aad !== false) {
			skippedFields.push(field)
			return
		}

		// Verify envelope integrity / decrypt for stale blind-index re-indexing
		try {
			;({ ivBytes, ciphertextBytes } = decodeEnvelopeBytes(envelope))
			;({ decryptAad, targetAad, allowUnboundFallback: allowUnboundAadFallback } = resolveFieldAadBinding(
				row, field, envelope, rowId, getRowId, options
			))
		} catch (err: unknown) {
			const decodeErr = createCodedError(
				`[reencryptBatch] ERR_REKEY_DECRYPT_FAILED: Envelope decoding failed for field '${field}' on row '${rowId}': ${toErrorMessage(err) || 'Malformed envelope'}`,
				'ERR_REKEY_DECRYPT_FAILED'
			)
			if (handleFieldError(decodeErr, field)) return
			throw decodeErr
		}

		let verifyKey = targetKey
		if (envelope.salt || envelope.kdf || envelope.iter !== undefined) {
			try {
				verifyKey = await getKey(options.targetKid, envelope)
			} catch (err: unknown) {
				ivBytes.fill(0)
				ciphertextBytes.fill(0)
				if (handleFieldError(toError(err), field)) return
				throw err
			}
		}

		let verifiedBuffer: ArrayBuffer | null
		let verifiedWithBoundAad = false
		try {
			const res = await decryptWithOptionalAadFallback(
				subtle, verifyKey, ivBytes, ciphertextBytes, decryptAad, envelope.aad, allowUnboundAadFallback
			)
			verifiedBuffer = res.buffer
			verifiedWithBoundAad = Boolean(res.usedAad && res.usedAad.byteLength > 0)
		} catch {
			verifiedBuffer = null
		}

		if (verifiedBuffer) {
			if (verifiedWithBoundAad) {
				try {
					if (reindexStale) {
						await updateFieldBlindIndexes(row, field, verifiedBuffer, options, patch, updatedFields)
						if (!updatedFields.includes(field)) {
							skippedFields.push(field)
						}
					} else {
						skippedFields.push(field)
					}
				} catch (err: unknown) {
					if (handleFieldError(toError(err), field)) return
					throw err
				} finally {
					new Uint8Array(verifiedBuffer).fill(0)
					ivBytes.fill(0)
					ciphertextBytes.fill(0)
				}
				return
			}
			// Envelope is already on targetKid but unbound (decrypted only via legacy fallback):
			// upgrade it in-place by re-encrypting with mandatory targetAad binding.
			decryptedBuffer = verifiedBuffer
		}

		// Target verification failed: only attempt keyring recovery when explicitly requested
		if (!decryptedBuffer) {
			let recoveredBuffer: ArrayBuffer | null = null
			if (options.recoverForgedTargetKid === true) {
				for (const otherKid of getKeyringKids(options.keyring)) {
					if (otherKid === options.targetKid) continue
					try {
						const otherKey = await getKey(otherKid, envelope)
						const res = await decryptWithOptionalAadFallback(
							subtle, otherKey, ivBytes, ciphertextBytes, decryptAad, envelope.aad, allowUnboundAadFallback
						)
						recoveredBuffer = res.buffer
						break
					} catch {
						// continue trying remaining keyring entries
					}
				}
			}

			if (recoveredBuffer) {
				decryptedBuffer = recoveredBuffer
			} else {
				ivBytes.fill(0)
				ciphertextBytes.fill(0)
				const integrityErr = createCodedError(
					`[reencryptBatch] ERR_REKEY_INTEGRITY_FAILED: Envelope for field '${field}' on row '${rowId}' claims targetKid '${options.targetKid}', but envelope integrity verification failed.`,
					'ERR_REKEY_INTEGRITY_FAILED'
				)
				if (handleFieldError(integrityErr, field)) return
				throw integrityErr
			}
		}
	}

	if (!decryptedBuffer) {
		const sourceKid = envelope.kid || 'default'
		let sourceKey: CryptoKey
		try {
			sourceKey = await getKey(sourceKid, envelope)
		} catch (err: unknown) {
			if (handleFieldError(toError(err), field)) return
			throw err
		}

		try {
			;({ decryptAad, targetAad, allowUnboundFallback: allowUnboundAadFallback } = resolveFieldAadBinding(
				row, field, envelope, rowId, getRowId, options
			))
			;({ ivBytes, ciphertextBytes } = decodeEnvelopeBytes(envelope))
		} catch (err: unknown) {
			const decodeErr = createCodedError(
				`[reencryptBatch] ERR_REKEY_DECRYPT_FAILED: Envelope decoding failed for field '${field}' on row '${rowId}': ${toErrorMessage(err) || 'Malformed envelope'}`,
				'ERR_REKEY_DECRYPT_FAILED'
			)
			if (handleFieldError(decodeErr, field)) return
			throw decodeErr
		}

		try {
			const res = await decryptWithOptionalAadFallback(
				subtle, sourceKey, ivBytes, ciphertextBytes, decryptAad, envelope.aad, allowUnboundAadFallback
			)
			decryptedBuffer = res.buffer
		} catch (err: unknown) {
			const decryptErr = createCodedError(
				`[reencryptBatch] ERR_REKEY_DECRYPT_FAILED: Decryption of field '${field}' on row '${rowId}' with key '${sourceKid}' failed: ${toErrorMessage(err) || 'Authentication tag mismatch'}`,
				'ERR_REKEY_DECRYPT_FAILED'
			)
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
			iv: newIv as BufferSource,
			additionalData: targetAad as BufferSource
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
			aad: true,
			aadScheme: options.buildAad ? 'explicit' : 'canonical-field-v1'
		}

		const fieldPatch: Record<string, unknown> = {}
		const fieldUpdated: string[] = []
		await updateFieldBlindIndexes(row, field, decryptedBuffer, options, fieldPatch, fieldUpdated)

		patch[field] = wasString ? JSON.stringify(newEnvelope) : newEnvelope
		updatedFields.push(field)
		Object.assign(patch, fieldPatch)
		for (const col of fieldUpdated) {
			if (!updatedFields.includes(col)) updatedFields.push(col)
		}
	} catch (err: unknown) {
		if (handleFieldError(toError(err), field)) return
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

