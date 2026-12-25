import type { IDataFilter, IDataSort, IProviderEncryptionOptions, TFilterTransportMode, TQueryTransportMethod } from '../types'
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
	if (Array.isArray(encryption.fields)) {
		for (const f of encryption.fields) {
			if (typeof f === 'string' && f) fields.add(f)
		}
	}
	for (const fieldSpec of [encryption.blindIndexFields, encryption.trigramFields] as const) {
		if (Array.isArray(fieldSpec)) {
			for (const f of fieldSpec) {
				if (typeof f === 'string' && f) fields.add(f)
			}
		} else if (fieldSpec && typeof fieldSpec === 'object') {
			for (const f of Object.keys(fieldSpec)) {
				if (f) fields.add(f)
			}
		}
	}
	const encWithBuckets = encryption as IProviderEncryptionOptions & {
		rangeBucketFields?: Record<string, unknown>
	}
	for (const map of [encryption.rangeBuckets, encryption.shadowBuckets, encWithBuckets.rangeBucketFields]) {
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
 * Reports whether an outbound server query (active filter or sort list) references any
 * field declared as encrypted or search-indexed in `encryption`.
 */
export function hasEncryptedOutboundQuery(
	filter: IDataFilter | null | undefined,
	sortList: IDataSort[] | undefined,
	encryption?: IProviderEncryptionOptions
): boolean {
	if (!encryption?.enabled) return false
	const encryptedFields = collectEncryptedFieldNames(encryption)
	if (encryptedFields.size === 0) return false
	if (filter && filter.active !== false && filterReferencesFields(filter, encryptedFields)) {
		return true
	}
	if (Array.isArray(sortList) && sortList.length > 0) {
		return sortList.some(
			item => typeof item?.field === 'string' && item.field.length > 0 && encryptedFields.has(item.field)
		)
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
		Partial<Pick<IEncryptedFilterRewriteOptions, 'version' | 'maxCandidateTokens' | 'knownBuckets'>>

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
	if (Object.prototype.hasOwnProperty.call(enc, 'expectedTokenScheme') && enc.expectedTokenScheme !== undefined) {
		options.expectedTokenScheme = enc.expectedTokenScheme
	}
	if (Object.prototype.hasOwnProperty.call(enc, 'persistedTokenScheme') && enc.persistedTokenScheme !== undefined) {
		options.persistedTokenScheme = enc.persistedTokenScheme
	}
	if (enc.requireTokenScheme !== undefined) options.requireTokenScheme = enc.requireTokenScheme
	if (enc.maxCandidateTokens !== undefined) options.maxCandidateTokens = enc.maxCandidateTokens
	if (enc.minSearchLength !== undefined) options.minSearchLength = enc.minSearchLength
	if (enc.knownBuckets) options.knownBuckets = enc.knownBuckets
	if (enc.allowSensitiveBucket !== undefined) options.allowSensitiveBucket = enc.allowSensitiveBucket
	if (enc.rangeBucketPolicy !== undefined) options.rangeBucketPolicy = enc.rangeBucketPolicy

	const rangeBuckets = enc.rangeBuckets || enc.shadowBuckets
	if (rangeBuckets && typeof rangeBuckets === 'object' && Object.keys(rangeBuckets).length > 0) {
		options.rangeBuckets = rangeBuckets
		configured = true
	}

	const allowHmacSearch = encryption.searchIndex !== false
	const blindIndexFieldList = Array.isArray(enc.blindIndexFields)
		? enc.blindIndexFields.filter((f): f is string => typeof f === 'string' && f.length > 0)
		: []
	const trigramFieldList = Array.isArray(enc.trigramFields)
		? enc.trigramFields.filter((f): f is string => typeof f === 'string' && f.length > 0)
		: []

	if (allowHmacSearch && !Array.isArray(enc.blindIndexFields) && enc.blindIndexFields && typeof enc.blindIndexFields === 'object' && Object.keys(enc.blindIndexFields).length > 0) {
		options.blindIndexFields = { ...enc.blindIndexFields }
		configured = true
	}
	if (allowHmacSearch && !Array.isArray(enc.trigramFields) && enc.trigramFields && typeof enc.trigramFields === 'object' && Object.keys(enc.trigramFields).length > 0) {
		options.trigramFields = { ...enc.trigramFields }
		configured = true
	}

	const activeBlindIndexList = allowHmacSearch ? blindIndexFieldList : []
	const activeTrigramList = allowHmacSearch ? trigramFieldList : []
	const needsDerivedHmacKey = activeBlindIndexList.length > 0 || activeTrigramList.length > 0

	if (needsDerivedHmacKey && !encryption.hmacKey) {
		throw new Error('[Katlux Providers] ERR_BIDX_MISSING_HMAC_KEY: String-array blindIndexFields or trigramFields require a dedicated hmacKey to rewrite outbound encrypted filters.')
	}

	if (encryption.searchIndex === true && !encryption.hmacKey && !options.blindIndexFields && !options.trigramFields) {
		throw new Error('[Katlux Providers] ERR_BIDX_MISSING_HMAC_KEY: searchIndex requires a dedicated hmacKey, blindIndexFields, or trigramFields to rewrite outbound encrypted filters.')
	}

	if (needsDerivedHmacKey && encryption.hmacKey) {
		const hmacKey = await CKeyManager.deriveBlindIndexHmacKey(encryption.hmacKey, {
			kdfIterations: encryption.kdfIterations,
			maxAllowedIterations: encryption.maxAllowedIterations
		})
		const kid = encryption.activeKid || encryption.kid || DEFAULT_BLIND_INDEX_KID
		const keyring = { activeKid: kid, keys: { [kid]: { key: hmacKey, status: 'active' as const } } }

		if (activeBlindIndexList.length > 0) {
			const blindIndexFields: Record<string, IBlindIndexFieldConfig> = {}
			for (const field of activeBlindIndexList) {
				blindIndexFields[field] = {
					keyring,
					column: `${field}_bidx`
				}
			}
			options.blindIndexFields = blindIndexFields
			configured = true
		}

		if (activeTrigramList.length > 0) {
			const trigramFields: Record<string, ITrigramFieldConfig> = {}
			for (const field of activeTrigramList) {
				trigramFields[field] = {
					keyring,
					column: `${field}_trigrams`
				}
			}
			options.trigramFields = trigramFields
			configured = true
		}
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
			'[Katlux Providers] ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK: Refusing to send a filter on encrypted field(s) to the server in plaintext. Configure explicit searchable encryption (blindIndexFields, trigramFields, or rangeBuckets) for the filtered field(s), or explicitly opt in with allowPlaintextServerFilter: true.'
		)
	}

	const rewritten = await rewriteEncryptedFilters(filter, rewriteOptions)
	const outbound = rewritten.filters as IDataFilter

	if (filterReferencesFields(outbound, encryptedFields)) {
		throw new Error(
			'[Katlux Providers] ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK: Refusing to send a filter on encrypted field(s) to the server in plaintext. Configure explicit searchable encryption (blindIndexFields, trigramFields, or rangeBuckets) for the filtered field(s).'
		)
	}
	return outbound
}

/**
 * Prepares a sort list for transmission to a remote server when field-level encryption is enabled.
 *
 * - Plaintext (non-encrypted) fields pass through unchanged.
 * - Encrypted fields with a `rangeBuckets` / `shadowBuckets` configuration are rewritten to sort
 *   coarsely by their companion bucket column (`${field}_bucket` or configured `column`).
 * - Unindexed encrypted fields (including raw AEAD ciphertext, blind-index, and trigram fields,
 *   which are cryptographically randomized and non-orderable) fail closed with
 *   `ERR_ENCRYPTED_SORT_UNSUPPORTED`, unless `allowPlaintextServerSort: true` is explicitly
 *   configured in non-strict mode.
 */
export function prepareOutboundSortList(
	sortList: IDataSort[],
	encryption?: IProviderEncryptionOptions
): IDataSort[] {
	if (!encryption?.enabled || !Array.isArray(sortList) || sortList.length === 0) {
		return sortList
	}

	const encryptedFields = collectEncryptedFieldNames(encryption)
	if (encryptedFields.size === 0) {
		return sortList
	}

	const encWithBuckets = encryption as IProviderEncryptionOptions & {
		rangeBucketFields?: Record<string, unknown>
	}

	return sortList.map((sortItem) => {
		const field = sortItem?.field
		if (typeof field !== 'string' || !field || !encryptedFields.has(field)) {
			return sortItem
		}

		const bucketEntry =
			encryption.rangeBuckets?.[field] ??
			encryption.shadowBuckets?.[field] ??
			encWithBuckets.rangeBucketFields?.[field]

		if (bucketEntry) {
			const bucketColumn =
				typeof bucketEntry === 'object' &&
				bucketEntry !== null &&
				'column' in bucketEntry &&
				typeof (bucketEntry as { column?: unknown }).column === 'string' &&
				(bucketEntry as { column: string }).column.length > 0
					? (bucketEntry as { column: string }).column
					: `${field}_bucket`

			return {
				...sortItem,
				field: bucketColumn
			}
		}

		if (encryption.allowPlaintextServerSort === true && !encryption.strict) {
			console.warn(
				`[Katlux Providers] Warning: Sorting by encrypted field "${field}" without an orderable range bucket index. Sort is sent as-is because allowPlaintextServerSort is enabled.`
			)
			return sortItem
		}

		throw new Error(
			`[Katlux Providers] ERR_ENCRYPTED_SORT_UNSUPPORTED: Refusing to forward server-side sort on encrypted field "${field}". Ciphertext and HMAC blind-index/trigram columns are cryptographically randomized and cannot be ordered on the server. Sort on a plaintext column, configure rangeBuckets for coarse bucket sorting, use a client-side provider, or explicitly opt in with allowPlaintextServerSort: true.`
		)
	})
}

/** Default URL character-length threshold for `filterTransport: 'auto'` before switching from GET to POST JSON body. */
export const DEFAULT_QUERY_LENGTH_THRESHOLD = 2048

function serializeOutboundQueryValue(value: unknown): string | undefined {
	if (value === undefined || value === null) return undefined
	if (value instanceof Date) {
		return Number.isNaN(value.getTime()) ? undefined : value.toISOString()
	}
	if (typeof value === 'object') {
		return JSON.stringify(value)
	}
	return String(value)
}

/**
 * Computes the serialized GET URL length for server query parameters (`filter`, `sortList`, etc.).
 */
export function estimateQueryUrlLength(apiUrl: string, queryParams: Record<string, unknown>): number {
	const searchParams = new URLSearchParams()
	for (const [k, v] of Object.entries(queryParams)) {
		const serialized = serializeOutboundQueryValue(v)
		if (serialized !== undefined) {
			searchParams.append(k, serialized)
		}
	}
	const qStr = searchParams.toString()
	if (!qStr) return apiUrl.length
	const separator = apiUrl.includes('?') ? '&' : '?'
	return apiUrl.length + separator.length + qStr.length
}

export interface IOutboundQueryTarget {
	url: string
	requestOptions: {
		method?: 'POST'
		query?: Record<string, unknown>
		body?: Record<string, unknown>
		isQuery?: boolean
	}
}

/**
 * Resolves the outbound HTTP target and RequestProvider options for server-side query requests.
 *
 * - Defaults to `POST` JSON body (`isQuery: true`) whenever `hasEncryptedQuery` is true so
 *   blind-index tokens, trigram arrays, range-bucket labels, and encrypted sort metadata never
 *   leak into URLs or HTTP access logs.
 * - Preserves `GET` URL query strings by default for non-encrypted queries.
 * - Explicit `queryMethod: 'GET'` or `filterTransport: 'query'` opts out to `GET` for legacy
 *   GET-only servers; `queryMethod: 'POST'` or `filterTransport: 'body'` always uses `POST`.
 * - `filterTransport: 'auto'` uses `POST` when `hasEncryptedQuery` is true or when the resolved
 *   `GET` URL exceeds `queryLengthThreshold` (default: `2048` characters).
 */
export function resolveOutboundQueryRequest(params: {
	apiUrl: string
	queryUrl?: string
	queryParams: Record<string, unknown>
	postBodyParams?: Record<string, unknown>
	queryMethod?: TQueryTransportMethod
	filterTransport?: TFilterTransportMode
	queryLengthThreshold?: number
	hasEncryptedQuery?: boolean
}): IOutboundQueryTarget {
	const {
		apiUrl,
		queryUrl,
		queryParams,
		postBodyParams,
		queryMethod,
		filterTransport,
		queryLengthThreshold,
		hasEncryptedQuery = false
	} = params

	let usePost: boolean
	if (queryMethod === 'POST') {
		usePost = true
	} else if (queryMethod === 'GET') {
		usePost = false
	} else if (filterTransport === 'body') {
		usePost = true
	} else if (filterTransport === 'query') {
		usePost = false
	} else if (filterTransport === 'auto') {
		const threshold =
			typeof queryLengthThreshold === 'number' && Number.isFinite(queryLengthThreshold) && queryLengthThreshold > 0
				? Math.floor(queryLengthThreshold)
				: DEFAULT_QUERY_LENGTH_THRESHOLD
		usePost = hasEncryptedQuery || estimateQueryUrlLength(apiUrl, queryParams) > threshold
	} else {
		usePost = hasEncryptedQuery
	}

	if (usePost) {
		return {
			url: queryUrl || apiUrl,
			requestOptions: {
				method: 'POST',
				body: postBodyParams ?? queryParams,
				isQuery: true
			}
		}
	}

	return {
		url: apiUrl,
		requestOptions: {
			query: queryParams
		}
	}
}

/**
 * Invalidates cache entries for both `apiUrl` and optional `queryUrl` prefixes.
 */
export async function clearQueryCachePrefixes(
	requestProvider: { cacheProvider?: { removeByPrefix(prefix: string, context?: unknown): Promise<void> } | null },
	apiUrl: string,
	queryUrl?: string,
	context?: unknown
): Promise<void> {
	const cache = requestProvider.cacheProvider
	if (!cache) return
	if (apiUrl) {
		await cache.removeByPrefix(apiUrl, context)
	}
	if (queryUrl && queryUrl !== apiUrl) {
		await cache.removeByPrefix(queryUrl, context)
	}
}
