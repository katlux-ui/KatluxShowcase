import type { IDataFilter, IProviderEncryptionOptions } from '../types'
import type { IEncryptedFilterRewriteOptions, IBlindIndexFieldConfig, ITrigramFieldConfig } from '../EncryptionProvider/types'
import { rewriteEncryptedFilters } from '../EncryptionProvider/rewriteEncryptedFilters'
import { CKeyManager } from '../EncryptionProvider/CKeyManager'
import { areKeysIdentical } from '../EncryptionProvider/cryptoUtils'

/** Default key identifier used for blind-index domain separation when none is configured. */
export const DEFAULT_BLIND_INDEX_KID = 'default'

/**
 * Collects all field names declared as encrypted or search-indexed in provider encryption options.
 */
export function collectEncryptedFieldNames(encryption?: IProviderEncryptionOptions): Set<string> {
	const fields = new Set<string>()
	if (!encryption) return fields
	const enc = encryption as IProviderEncryptionOptions &
		Partial<Pick<IEncryptedFilterRewriteOptions, 'blindIndexFields' | 'trigramFields'>>
	if (Array.isArray(encryption.fields)) {
		for (const f of encryption.fields) {
			if (typeof f === 'string' && f) fields.add(f)
		}
	}
	for (const mapName of ['blindIndexFields', 'trigramFields', 'rangeBuckets', 'shadowBuckets'] as const) {
		const map = enc[mapName]
		if (map && typeof map === 'object') {
			for (const f of Object.keys(map)) {
				if (f) fields.add(f)
			}
		}
	}
	return fields
}

/**
 * Deep-scans a filter AST and reports whether any of the given field names is referenced,
 * either as a criteria dictionary key (`{ ssn: '...' }`) or as a direct descriptor (`{ field: 'ssn' }`).
 */
export function filterReferencesFields(node: unknown, fields: ReadonlySet<string>, seen: WeakSet<object> = new WeakSet()): boolean {
	if (!node || typeof node !== 'object') return false
	if (seen.has(node as object)) return false
	seen.add(node as object)

	if (Array.isArray(node)) {
		return node.some(child => filterReferencesFields(child, fields, seen))
	}
	if (node instanceof Set) {
		return Array.from(node).some(child => filterReferencesFields(child, fields, seen))
	}

	const record = node as Record<string, unknown>
	if (typeof record.field === 'string' && fields.has(record.field)) return true
	for (const [key, value] of Object.entries(record)) {
		if (fields.has(key)) return true
		if (value && typeof value === 'object' && filterReferencesFields(value, fields, seen)) return true
	}
	return false
}

/**
 * Builds rewriteEncryptedFilters options from a provider's encryption configuration.
 * Returns null when no searchable encryption (blind index / trigram / range bucket) is configured.
 */
export async function buildEncryptedFilterRewriteOptions(
	encryption: IProviderEncryptionOptions
): Promise<IEncryptedFilterRewriteOptions | null> {
	const enc = encryption as IProviderEncryptionOptions &
		Partial<Pick<IEncryptedFilterRewriteOptions, 'version' | 'maxCandidateTokens' | 'knownBuckets' | 'blindIndexFields' | 'trigramFields'>>

	if (encryption.key && encryption.hmacKey && areKeysIdentical(encryption.key, encryption.hmacKey)) {
		throw new Error('[Katlux Providers] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
	}

	const options: IEncryptedFilterRewriteOptions = {}
	let configured = false

	if (enc.locale !== undefined) options.locale = enc.locale
	if (enc.asciiFold !== undefined) options.asciiFold = enc.asciiFold
	if (enc.normalizer !== undefined) options.normalizer = enc.normalizer
	if (enc.normalizerId !== undefined) options.normalizerId = enc.normalizerId
	if (enc.tokenVersion !== undefined) options.version = enc.tokenVersion
	if (enc.version !== undefined) options.version = enc.version
	if (enc.versionTag !== undefined) options.versionTag = enc.versionTag
	if (enc.previousVersions !== undefined) options.previousVersions = enc.previousVersions
	if (enc.allowLegacyUnscopedTokens !== undefined) options.allowLegacyUnscopedTokens = enc.allowLegacyUnscopedTokens
	if (enc.expectedTokenScheme !== undefined) options.expectedTokenScheme = enc.expectedTokenScheme
	if (enc.maxCandidateTokens !== undefined) options.maxCandidateTokens = enc.maxCandidateTokens
	if (enc.knownBuckets) options.knownBuckets = enc.knownBuckets
	if (enc.allowSensitiveBucket !== undefined) options.allowSensitiveBucket = enc.allowSensitiveBucket

	const rangeBuckets = enc.rangeBuckets || enc.shadowBuckets
	if (rangeBuckets && typeof rangeBuckets === 'object') {
		options.rangeBuckets = rangeBuckets
		configured = true
	}

	if (enc.blindIndexFields && typeof enc.blindIndexFields === 'object') {
		options.blindIndexFields = { ...enc.blindIndexFields }
		configured = true
	}
	if (enc.trigramFields && typeof enc.trigramFields === 'object') {
		options.trigramFields = { ...enc.trigramFields }
		configured = true
	}

	if (encryption.searchIndex === true && !encryption.hmacKey && !options.blindIndexFields && !options.trigramFields) {
		throw new Error('[Katlux Providers] ERR_BIDX_MISSING_HMAC_KEY: searchIndex requires a dedicated hmacKey, blindIndexFields, or trigramFields to rewrite outbound encrypted filters.')
	}

	if (encryption.hmacKey && encryption.searchIndex !== false && Array.isArray(encryption.fields) && encryption.fields.length > 0) {
		const hmacKey = await CKeyManager.deriveBlindIndexHmacKey(encryption.hmacKey, {
			kdfIterations: encryption.kdfIterations,
			maxAllowedIterations: encryption.maxAllowedIterations
		})
		const kid = encryption.activeKid || encryption.kid || DEFAULT_BLIND_INDEX_KID
		const keyring = { activeKid: kid, keys: { [kid]: { key: hmacKey, status: 'active' as const } } }
		const blindIndexFields: Record<string, IBlindIndexFieldConfig> = options.blindIndexFields
			? { ...(options.blindIndexFields as Record<string, IBlindIndexFieldConfig>) }
			: {}
		const trigramFields: Record<string, ITrigramFieldConfig> = options.trigramFields
			? { ...(options.trigramFields as Record<string, ITrigramFieldConfig>) }
			: {}
		for (const field of encryption.fields) {
			if (!blindIndexFields[field] && !trigramFields[field]) {
				blindIndexFields[field] = {
					keyring,
					column: `${field}_bidx`
				}
				trigramFields[field] = {
					keyring,
					column: `${field}_trigrams`
				}
			}
		}
		options.blindIndexFields = blindIndexFields
		options.trigramFields = trigramFields
		configured = true
	}

	return configured ? options : null
}

/**
 * Prepares a filter for transmission to a remote server.
 *
 * When field-level encryption and searchable encryption are enabled, every criterion on an encrypted
 * field is rewritten into blind-index / trigram / range-bucket tokens via rewriteEncryptedFilters.
 * Fails closed by default whenever an encrypted field would be serialized in plaintext, unless
 * `allowPlaintextServerFilter: true` is explicitly configured in non-strict mode.
 */
export async function prepareOutboundFilter(
	filter: IDataFilter,
	encryption?: IProviderEncryptionOptions
): Promise<IDataFilter> {
	if (!encryption?.enabled) {
		return filter
	}
	const encryptedFields = collectEncryptedFieldNames(encryption)
	if (encryptedFields.size === 0 || !filterReferencesFields(filter, encryptedFields)) {
		return filter
	}

	const rewriteOptions = await buildEncryptedFilterRewriteOptions(encryption)
	if (!rewriteOptions) {
		if (encryption.allowPlaintextServerFilter === true && !encryption.strict) {
			console.warn(
				'[Katlux Providers] Warning: Filter references encrypted field(s) without client-side searchable encryption (hmacKey / blindIndexFields / trigramFields / rangeBuckets). Filter is sent as-is because allowPlaintextServerFilter is enabled.'
			)
			return filter
		}
		throw new Error(
			'[Katlux Providers] ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK: Refusing to send a filter on encrypted field(s) to the server in plaintext. Configure searchable encryption (searchIndex + hmacKey, blindIndexFields, trigramFields or rangeBuckets) for the filtered field(s), or explicitly opt in with allowPlaintextServerFilter: true.'
		)
	}

	const rewritten = await rewriteEncryptedFilters(filter, rewriteOptions)
	const outbound = rewritten.filters as IDataFilter

	if (filterReferencesFields(outbound, encryptedFields)) {
		throw new Error(
			'[Katlux Providers] ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK: Refusing to send a filter on encrypted field(s) to the server in plaintext. Configure searchable encryption (searchIndex + hmacKey, blindIndexFields, trigramFields or rangeBuckets) for the filtered field(s).'
		)
	}
	return outbound
}
