import type { TDataRow } from '../../types/data'
import type { IDataFilter } from '../../types/filter'
import type { INormalizeOptions } from '../../utils/normalization'

/**
 * Lifecycle status for blind-index HMAC keys in a multi-KID keyring.
 */
export type TBlindIndexKeyStatus = 'active' | 'search-only' | 'retired'

/**
 * Date bucketing granularity options for shadow range buckets.
 */
export type TDateBucketGranularity = 'year' | 'quarter' | 'month' | 'week' | 'day'

/**
 * Schema-driven sensitivity classification for range-bucketed fields.
 * Language-independent alternative to field-name heuristics.
 *
 * Every range-bucketed field MUST declare an explicit classification — either `'standard'`
 * (a conscious declaration that the field is non-sensitive and receives universal floors)
 * or a high-sensitivity class (`'financial' | 'identifier' | 'creditScore' | 'age' | 'sensitiveDate'`) —
 * unless `rangeBucketPolicy.requireClassification: false` is explicitly opted in for legacy migration.
 */
export type TRangeBucketSensitivity =
	| 'standard'
	| 'financial'
	| 'identifier'
	| 'creditScore'
	| 'age'
	| 'sensitiveDate'

/**
 * Action taken at index build time when a shadow bucket holds fewer rows than `minBucketOccupancy`.
 */
export type TBucketOccupancyAction = 'warn' | 'throw'

/**
 * Single under-occupied shadow bucket detected during index-time k-anonymity validation.
 */
export interface IBucketOccupancyViolation {
	readonly field: string
	readonly bucket: string
	readonly occupancy: number
	readonly minBucketOccupancy: number
}

/**
 * Result returned by `CSearchIndex.validateBucketOccupancy()` / `evaluateBucketOccupancy()`.
 */
export interface IBucketOccupancyCheckResult {
	readonly valid: boolean
	readonly minBucketOccupancy?: number
	readonly action: TBucketOccupancyAction
	readonly totalBucketsChecked: number
	readonly violations: readonly IBucketOccupancyViolation[]
}

/**
 * Custom per-field range bucket policy rule.
 */
export interface IRangeBucketFieldPolicyRule {
	readonly classification?: TRangeBucketSensitivity
	readonly minStep?: number
	readonly maxBucketCount?: number
	readonly allowedGranularities?: readonly TDateBucketGranularity[]
	/** Optional per-field minimum bucket occupancy (k-anonymity threshold, integer >= 1). */
	readonly minBucketOccupancy?: number
	/** Optional per-field action when bucket occupancy falls below `minBucketOccupancy` (`'warn'` | `'throw'`). */
	readonly minBucketOccupancyAction?: TBucketOccupancyAction
}

/**
 * Schema/configuration-driven range bucket security policy override.
 * Enforces explicit sensitivity classification (fail-closed by default), language-independent
 * minimum widths, bucket counts, coarse date granularities, and optional index-time k-anonymity.
 */
export interface IRangeBucketPolicyOverride {
	/**
	 * Require every range-bucketed field to declare an explicit sensitivity classification
	 * (`config.sensitivity`, `options.sensitivity`, or `fieldPolicies[field]`) before bucketing
	 * is permitted (default: `true` — fail-closed with `ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD`).
	 *
	 * Set to `false` only as a temporary migration opt-out for legacy configurations; unclassified
	 * fields will emit a warning while universal floors and defense-in-depth keyword heuristics
	 * remain active.
	 */
	requireClassification?: boolean
	/** Minimum numeric bucket width floor applied to all non-class fields (cannot weaken built-in floor without allowNarrowStep) */
	defaultMinStep?: number
	/** Maximum allowed bucket count across a bounded or observed numeric domain (default: 200) */
	defaultMaxBucketCount?: number
	/** Allowed coarse date granularities for general fields (intersection with built-in coarse default ['year', 'quarter', 'month']) */
	defaultAllowedDateGranularities?: readonly TDateBucketGranularity[]
	/**
	 * Optional index-time k-anonymity floor: minimum number of indexed rows (`k`, integer >= 1)
	 * required in each populated shadow bucket. Omit or leave `undefined` to opt out.
	 */
	minBucketOccupancy?: number
	/**
	 * Action taken when any populated shadow bucket holds fewer than `minBucketOccupancy` rows
	 * at index build time (`'warn'` by default; `'throw'` fails closed with `ERR_BUCKET_OCCUPANCY_TOO_LOW`).
	 */
	minBucketOccupancyAction?: TBucketOccupancyAction
	/** Language-independent schema mapping of field names (e.g. 'maas', 'tckn', 'dogum_tarihi') to sensitivity classes or custom rules */
	fieldPolicies?: Record<string, TRangeBucketSensitivity | IRangeBucketFieldPolicyRule>
}

/**
 * Options controlling bucket width validation, explicit sensitivity classification,
 * schema-driven policy rules, and narrow-bucket opt-in behavior.
 */
export interface IRangeBucketValidationOptions {
	minStep?: number
	minBucketWidth?: number
	maxBucketCount?: number
	allowedGranularities?: readonly TDateBucketGranularity[]
	/** Language-independent schema sensitivity class for the validated field (`'standard'` or a sensitive class) */
	sensitivity?: TRangeBucketSensitivity
	/** Schema/configuration-driven policy override (requireClassification, fieldPolicies, defaultMinStep, defaultMaxBucketCount, defaultAllowedDateGranularities) */
	policy?: IRangeBucketPolicyOverride
	/**
	 * Require an explicit sensitivity classification (`sensitivity` or `policy.fieldPolicies`)
	 * before range bucketing is permitted (defaults to `policy?.requireClassification ?? true`).
	 * Set to `false` only as a temporary migration opt-out.
	 */
	requireClassification?: boolean
	allowNarrowStep?: boolean
	allowNarrowGranularity?: boolean
	/** Explicit opt-in required to use range bucketing on high-sensitivity fields. */
	allowSensitiveBucket?: boolean
}

/**
 * Configuration for date/timestamp shadow range bucketing.
 *
 * @security Deterministic Shadow-Bucket Range Index:
 * Plaintext/hashed bucket tokens reveal record group frequency, bucket ordering, and
 * temporal distribution profiling (equivalent to coarse Order-Preserving Encryption).
 * Not IND-CPA / not zero-leakage.
 *
 * Coarse granularities (`'year'`, `'quarter'`, `'month'`) are allowed by default across all fields.
 * Fine granularities (`'week'`, `'day'`) — especially day-precision buckets that expose exact calendar dates —
 * throw `ERR_BUCKET_STEP_TOO_NARROW` across ALL fields unless `allowNarrowGranularity: true` is explicitly
 * opted in on that field.
 */
export interface IDateRangeBucketConfig {
	type: 'date'
	granularity?: TDateBucketGranularity
	minDate?: Date | string | number
	maxDate?: Date | string | number
	/** Language-independent sensitivity classification for this field */
	sensitivity?: TRangeBucketSensitivity
	/** Optional tighter subset of permitted date granularities for this field */
	allowedGranularities?: readonly TDateBucketGranularity[]
	/** Explicit per-field opt-in to allow fine granularities ('week', 'day', or 'month' on sensitive dates) with a warning */
	allowNarrowGranularity?: boolean
	/** Explicit opt-in to allow range bucketing on high-sensitivity fields */
	allowSensitiveBucket?: boolean
}

/**
 * Configuration for stepped numeric shadow range bucketing.
 *
 * @security Deterministic Shadow-Bucket Range Index:
 * Stepped buckets leak value frequency distributions and ordering relations across buckets
 * (coarse OPE-equivalent leakage; NOT IND-CPA and NOT zero-leakage).
 *
 * Universal minimum bucket width (`DEFAULT_MIN_BUCKET_STEP` = 100) and maximum bucket count
 * cap (`DEFAULT_MAX_BUCKET_COUNT` = 200, enforced upfront on bounded domains and across observed
 * indexed / resolved buckets on open-ended domains) apply across all fields regardless of naming or locale.
 * Declare `sensitivity` explicitly for high-sensitivity numeric data (`'financial'`, `'identifier'`, etc.),
 * or keep sensitive columns as unindexed AES-256-GCM.
 */
export interface ISteppedRangeBucketConfig {
	type: 'stepped'
	step: number
	min?: number
	max?: number
	ceiling?: number
	floor?: number
	/** Language-independent sensitivity classification for this field */
	sensitivity?: TRangeBucketSensitivity
	/** Minimum allowed bucket step width (tighten-only above policy floor; defaults to `DEFAULT_MIN_BUCKET_STEP` = 100) */
	minStep?: number
	/** Alias for `minStep`: minimum allowed bucket interval width (tighten-only above policy floor) */
	minBucketWidth?: number
	/** Optional tighter maximum bucket count cap across a bounded or observed domain (default: 200) */
	maxBucketCount?: number
	/** Explicit opt-in to allow steps below the effective floor or bucket counts above `maxBucketCount` (emits a configuration warning; `step <= 0` still rejected) */
	allowNarrowStep?: boolean
	/** Explicit opt-in to allow range bucketing on high-sensitivity fields */
	allowSensitiveBucket?: boolean
}

/**
 * Configuration for tier / threshold numeric shadow range bucketing.
 *
 * @security Deterministic Shadow-Bucket Range Index:
 * Threshold buckets leak bucket membership frequency and ordering across tiers (NOT zero-leakage).
 *
 * All threshold values must be finite numbers (`ERR_BUCKET_INVALID_THRESHOLDS` on `NaN`/`Infinity`).
 * Universal minimum threshold gap (`DEFAULT_MIN_BUCKET_STEP` = 100) and maximum tier count
 * (`DEFAULT_MAX_BUCKET_COUNT` = 200) are enforced across all fields regardless of field naming or locale.
 */
export interface ITierRangeBucketConfig {
	type: 'tier' | 'threshold'
	thresholds: number[]
	/** Language-independent sensitivity classification for this field */
	sensitivity?: TRangeBucketSensitivity
	/** Minimum allowed interval gap between consecutive thresholds (tighten-only above policy floor; defaults to `DEFAULT_MIN_BUCKET_STEP` = 100) */
	minStep?: number
	/** Alias for `minStep`: minimum allowed threshold gap width (tighten-only above policy floor) */
	minBucketWidth?: number
	/** Optional tighter maximum tier bucket count cap (default: 200) */
	maxBucketCount?: number
	/** Explicit opt-in to allow threshold gaps below the effective floor (emits a configuration warning) */
	allowNarrowStep?: boolean
	/** Explicit opt-in to allow range bucketing on high-sensitivity fields */
	allowSensitiveBucket?: boolean
}

/**
 * Union type of all shadow range bucket configurations.
 */
export type TRangeBucketConfig = IDateRangeBucketConfig | ISteppedRangeBucketConfig | ITierRangeBucketConfig

/**
 * Keyring mapping key IDs to HMAC CryptoKeys and their lifecycle status.
 * Exactly one key must be 'active', matching activeKid.
 */
export interface IBlindIndexKeyring {
	/** Active key identifier used for all write-time blind index token generation */
	activeKid: string
	/** Dictionary of key descriptors and their lifecycle statuses */
	keys: Record<string, { key: CryptoKey; status: TBlindIndexKeyStatus; algorithm?: string }>
}

/**
 * Coded error identifiers for blind-index scheme and framing verification failures.
 */
export type TBlindIndexSchemeErrorCode =
	| 'ERR_BIDX_SCHEME_MISSING'
	| 'ERR_BIDX_SCHEME_UNKNOWN'
	| 'ERR_BIDX_SCHEME_MISMATCH'
	| 'ERR_BIDX_UNSUPPORTED_FRAMING'

/**
 * Parsed components of a canonical blind-index scheme identifier produced by `computeBlindIndexSchemeId`.
 */
export interface IParsedBlindIndexScheme {
	/** Framing protocol identifier (e.g. `'lp1'`) */
	framing: string
	/** Domain-separation scope (`'field-type'`, `'field-type+kid'`, `'unscoped'`, or `'unscoped+kid'`) */
	scope: 'field-type' | 'field-type+kid' | 'unscoped' | 'unscoped+kid'
	/** Whether `kid` is framed into the HMAC input */
	includeKidInHmac: boolean
	/** Whether tokens omit field+type domain separation */
	legacyUnscopedTokens: boolean
	/** Decoded locale identifier (`'default'` when omitted) */
	locale: string
	/** Whether ASCII folding is enabled */
	asciiFold: boolean
	/** Decoded normalizer identifier (`'none'`, `'custom'`, or `normalizerId`) */
	norm: string
}

/**
 * Diagnostic context options for `assertValidBlindIndexSchemeId`.
 */
export interface IAssertBlindIndexSchemeOptions {
	/** Optional logical field name for error diagnostics */
	field?: string
	/** Optional persistence column name (e.g. `'email_bidx_scheme'`) for error diagnostics */
	column?: string
	/** Optional caller identifier prefix for error messages (default: `'CKeyManager'`) */
	caller?: string
	/** Additional compatible scheme identifiers permitted during rolling migrations */
	allowedSchemes?: readonly string[]
}

/**
 * Options for query-time verification of a row's persisted blind-index and trigram scheme metadata.
 */
export interface IVerifyRowBlindIndexSchemeOptions extends INormalizeOptions {
	/** Expected canonical scheme identifier (computed automatically from normalization/scope options when omitted) */
	expectedSchemeId?: string
	/** Additional compatible scheme identifiers permitted during rolling migrations */
	allowedSchemes?: readonly string[]
	/** Allow legacy unscoped tokens (`scope=unscoped`) in addition to `scope=field-type` */
	allowLegacyUnscopedTokens?: boolean
	/** Explicit migration opt-out to accept rows without a `*_scheme` column (default: false — fail closed with ERR_BIDX_SCHEME_MISSING) */
	allowUntaggedLegacyTokens?: boolean
	/** Expected token version identifier (used when `versionTag` is `true`) */
	version?: string | number
	/** Expected inline token version tag prefix (`false`/undefined = untagged hex, `true` = `${version}:`, string = `${versionTag}:`) */
	versionTag?: string | boolean
	/** Additional allowed inline token version tag prefixes during rolling migrations (e.g. `['v1', 'unversioned']`) */
	allowedVersionTags?: ReadonlyArray<string | number>
	/** Custom blind-index token column name (defaults to `${field}_bidx` or `${field}_token`) */
	column?: string
	/** Custom blind-index scheme column name (defaults to `${column}_scheme`) */
	schemeColumn?: string
	/** Custom trigram token column name (defaults to `${field}_trigrams` or `${field}_tri`) */
	trigramColumn?: string
	/** Custom trigram scheme column name (defaults to `${trigramColumn}_scheme`) */
	trigramSchemeColumn?: string
	/** Optional caller identifier prefix for error messages */
	caller?: string
}

/**
 * Historical or alternate version configuration for multi-version blind-index query expansion.
 */
export interface IBlindIndexVersionConfig extends INormalizeOptions {
	/** Schema or token version identifier */
	version?: string | number
	/** Optional version tag prefix (false = unprefixed hex, true = `${version}:`, string = `${versionTag}:`) */
	versionTag?: string | boolean
	/** Also emit legacy unscoped tokens for this version entry */
	allowLegacyUnscopedTokens?: boolean
	/** Alias for allowLegacyUnscopedTokens */
	legacyUnscopedTokens?: boolean
	/** Framing protocol version (only `'lp1'` is supported) */
	framing?: 'lp1'
}

/**
 * Blind-index field configuration options.
 */
export interface IBlindIndexFieldConfig extends INormalizeOptions {
	/** Custom target persistence column name (defaults to `${fieldName}_bidx`) */
	column?: string
	/** Optional custom trigram column name (defaults to `${fieldName}_trigrams`) */
	trigramColumn?: string
	/** Blind index keyring */
	keyring: IBlindIndexKeyring
	/** Optional schema or token version identifier */
	version?: string | number
	/** Optional version tag prefix for matching versioned tokens */
	versionTag?: string | boolean
	/** Historical token versions/configs to query alongside the current version */
	previousVersions?: Array<string | number | IBlindIndexVersionConfig>
	/** Allow matching legacy unscoped tokens alongside domain-separated tokens during migration */
	allowLegacyUnscopedTokens?: boolean
	/** Expected persisted token scheme identifier for this field; throws ERR_BIDX_SCHEME_MISSING or ERR_BIDX_SCHEME_MISMATCH on absence/divergence */
	expectedTokenScheme?: string | null
	/** Persisted token scheme tag read from storage for this field; throws ERR_BIDX_SCHEME_MISSING, ERR_BIDX_SCHEME_UNKNOWN, or ERR_BIDX_SCHEME_MISMATCH */
	persistedTokenScheme?: string | null
	/** Framing protocol version (only `'lp1'` is supported) */
	framing?: 'lp1'
}

/**
 * Trigram substring search field configuration options.
 */
export interface ITrigramFieldConfig extends INormalizeOptions {
	/** Custom target persistence column name (defaults to `${fieldName}_trigrams`) */
	column?: string
	/** Blind index keyring */
	keyring: IBlindIndexKeyring
	/** Optional schema or token version identifier */
	version?: string | number
	/** Optional version tag prefix for matching versioned tokens */
	versionTag?: string | boolean
	/** Historical token versions/configs to query alongside the current version */
	previousVersions?: Array<string | number | IBlindIndexVersionConfig>
	/** Allow matching legacy unscoped tokens alongside domain-separated tokens during migration */
	allowLegacyUnscopedTokens?: boolean
	/** Expected persisted token scheme identifier for this field; throws ERR_BIDX_SCHEME_MISSING or ERR_BIDX_SCHEME_MISMATCH on absence/divergence */
	expectedTokenScheme?: string | null
	/** Persisted token scheme tag read from storage for this field; throws ERR_BIDX_SCHEME_MISSING, ERR_BIDX_SCHEME_UNKNOWN, or ERR_BIDX_SCHEME_MISMATCH */
	persistedTokenScheme?: string | null
	/** Framing protocol version (only `'lp1'` is supported) */
	framing?: 'lp1'
}

/**
 * Range bucket persistence field configuration options.
 *
 * @security Deterministic Shadow-Bucket Range Index: reveals bucket frequency distributions
 * and relative ordering; not IND-CPA / not zero-leakage. Avoid narrow widths on
 * high-sensitivity fields (`salary`, `age`, `birthDate`, `creditScore`).
 */
export interface IRangeBucketFieldConfig {
	/** Custom target persistence column name (defaults to `${fieldName}_bucket`) */
	column?: string
	/** Range bucketing configuration ('date', 'stepped', or 'tier') */
	config: TRangeBucketConfig
	/** Language-independent sensitivity classification for this field */
	sensitivity?: TRangeBucketSensitivity
	/** Explicit opt-in to allow range bucketing on high-sensitivity fields */
	allowSensitiveBucket?: boolean
}

/**
 * Options for computing blind index HMAC-SHA256 tokens, supporting normalization and domain separation.
 */
export interface IBlindIndexOptions extends INormalizeOptions {
	/** Field name domain context (prevents cross-field token equality) */
	field?: string
	/** Token type domain context ('eq' for exact equality, 'tri' for substring trigrams) */
	type?: 'eq' | 'tri'
	/** Optional Key Identifier */
	kid?: string
	/** Optional schema or token version identifier */
	version?: string | number
	/** Optional version tag prefix for the generated token (e.g. 'v1' produces 'v1:<token>') */
	versionTag?: string | boolean
	/**
	 * PBKDF2 iteration count for blind index HMAC key derivation from passphrase strings
	 * (default: 600,000; enforced within [1,000, maxAllowedIterations] without clamping).
	 * Edge runtimes such as Cloudflare Workers cap PBKDF2 at 100,000 iterations.
	 */
	kdfIterations?: number
}

/**
 * Options for rewriteEncryptedFilters.
 */
export interface IEncryptedFilterRewriteOptions extends INormalizeOptions {
	/** Map of field names to their blind-index column configuration or keyring */
	blindIndexFields?: Record<string, IBlindIndexFieldConfig | IBlindIndexKeyring>
	/** Map of field names to their trigram substring search configuration or keyring */
	trigramFields?: Record<string, ITrigramFieldConfig | IBlindIndexKeyring>
	/** Map of field names to their range bucket configuration or TRangeBucketConfig */
	rangeBucketFields?: Record<string, IRangeBucketFieldConfig | TRangeBucketConfig>
	/** Direct map of field names to TRangeBucketConfig (alias for rangeBucketFields) */
	rangeBuckets?: Record<string, TRangeBucketConfig>
	/** Optional known bucket keys present in persistence store */
	knownBuckets?: Record<string, Iterable<string>>
	/** Maximum allowable candidate tokens across all expanded values (defaults to 500) */
	maxCandidateTokens?: number
	/**
	 * Minimum post-normalization character length for trigram substring queries (default: 3; effective floor: 3).
	 * Substring queries whose normalized length (after NFKC, trim, case/locale/ASCII folding, and custom `normalizer`)
	 * is shorter than this limit throw `ERR_TRIGRAM_QUERY_TOO_SHORT`.
	 */
	minSearchLength?: number
	/** Optional normalization options override */
	normalizeOptions?: INormalizeOptions
	/** Explicit opt-in to allow range bucketing on high-sensitivity fields */
	allowSensitiveBucket?: boolean
	/** Schema/configuration-driven range bucket security policy override */
	rangeBucketPolicy?: IRangeBucketPolicyOverride
	/** Generic fields map that may contain blindIndex, trigrams, and rangeBuckets */
	fields?: Record<string, Record<string, unknown>>
	/** Optional schema or token version identifier for generated query tokens */
	version?: string | number
	/** Optional version tag prefix for generated query tokens (e.g. true -> `${version}:`, or explicit 'v2') */
	versionTag?: string | boolean
	/** Historical token versions/configs to expand into query candidates during rolling re-indexing */
	previousVersions?: Array<string | number | IBlindIndexVersionConfig>
	/** When true, also emits legacy unscoped equality tokens alongside field+type scoped tokens (default: false) */
	allowLegacyUnscopedTokens?: boolean
	/** Expected persisted token scheme identifier (from computeBlindIndexSchemeId); throws ERR_BIDX_SCHEME_MISSING if empty/null or ERR_BIDX_SCHEME_MISMATCH if options diverge */
	expectedTokenScheme?: string | null
	/** Persisted token scheme tag read from storage (e.g. `*_bidx_scheme`); throws ERR_BIDX_SCHEME_MISSING, ERR_BIDX_SCHEME_UNKNOWN, or ERR_BIDX_SCHEME_MISMATCH */
	persistedTokenScheme?: string | null
	/** When true, requires an explicit `expectedTokenScheme` or `persistedTokenScheme` (top-level or per-field) and fails closed with ERR_BIDX_SCHEME_MISSING if absent */
	requireTokenScheme?: boolean
	/** Framing protocol version (only `'lp1'` is supported) */
	framing?: 'lp1'
}

/**
 * Result returned by rewriteEncryptedFilters.
 */
export interface IRewrittenEncryptedFilters {
	/** Transformed filter or array of filters with expanded blind-index candidate tokens */
	filters: IDataFilter | IDataFilter[]
	/** Total candidate tokens generated across all filters */
	totalCandidateTokens: number
	/** Deterministic token scheme identifier covering normalization options, scope, and framing */
	tokenSchemeId?: string
}

/**
 * Alias for IRewrittenEncryptedFilters for backward compatibility.
 */
export type IRewrittenPersistenceQuery = IRewrittenEncryptedFilters

/**
 * Options for reencryptBatch.
 */
export interface IReencryptBatchOptions<TRow = TDataRow> extends INormalizeOptions {
	/** Target Key Identifier to migrate payloads to */
	targetKid: string
	/** Keyring containing source keys and target key */
	keyring: Record<string, CryptoKey | string | Uint8Array | (() => Promise<CryptoKey>)>
	/** Model fields containing IEncryptedPayload envelopes */
	encryptedFields: string[]
	/** Model fields to compute and migrate trigram substring search tokens for */
	trigramFields?: string[]
	/** Direct blind index keyring for blind index and trigram computation */
	blindIndexKeyring?: IBlindIndexKeyring
	/** Optional blind index configuration for sensitive fields */
	blindIndex?: {
		fields?: string[]
		/** Optional fields to compute and migrate trigram substring search tokens for */
		trigramFields?: string[]
		keyring: IBlindIndexKeyring
		/** Optional mapping from field name to persistence column name (defaults to `${fieldName}_bidx`) */
		columnMap?: Record<string, string>
		/**
		 * @deprecated Field+type domain separation (`{ field, type: 'eq' }`) is now enabled by default.
		 * Use `legacyUnscopedTokens: true` to explicitly opt out for legacy unscoped datasets.
		 */
		domainSeparation?: boolean
		/** Opt out of field+type domain separation for legacy unscoped blind-index columns (default: false) */
		legacyUnscopedTokens?: boolean
		/** Optional normalization locale */
		locale?: string
		/** Optional normalization ASCII folding */
		asciiFold?: boolean
		/** Optional custom normalizer */
		normalizer?: (value: string) => string
		/** Optional stable identifier for custom normalizer */
		normalizerId?: string
		/** Schema or token version identifier (required when re-indexing blind-index or trigram fields unless top-level `tokenVersion` is set) */
		version?: string | number
		/** Optional version tag prefix for regenerated tokens */
		versionTag?: string | boolean
		/** Optional column name for version metadata (defaults to `${bidxCol}_version`) */
		versionColumn?: string
		/** Optional mapping from field name to version column name */
		versionColumnMap?: Record<string, string>
		/** Persist token scheme identifier (`computeBlindIndexSchemeId`) into `${col}_scheme` (or `schemeColumn`). Defaults to `true` when blind-index or trigram re-indexing is enabled; set `false` explicitly only to omit scheme metadata. */
		persistScheme?: boolean
		/** Optional column name for persisted token scheme identifier (defaults to `${bidxCol}_scheme`) */
		schemeColumn?: string
		/** Optional mapping from field name to scheme column name */
		schemeColumnMap?: Record<string, string>
		/** Explicitly allow re-indexing rows whose persisted scheme changed without bumping `version` (default: false -> throws ERR_REINDEX_VERSION_BUMP_REQUIRED) */
		allowSameVersionReindex?: boolean
	}
	/** Optional normalization options override */
	normalizeOptions?: INormalizeOptions
	/** Opt out of field+type domain separation for legacy unscoped blind-index columns (default: false) */
	legacyUnscopedTokens?: boolean
	/** Schema or token version identifier for regenerated blind index tokens (required whenever blind-index or trigram re-indexing is configured, unless `blindIndex.version` is set) */
	tokenVersion?: string | number
	/** Optional version tag prefix for regenerated blind index tokens */
	versionTag?: string | boolean
	/** Persist token scheme identifier (`computeBlindIndexSchemeId`) alongside regenerated tokens (defaults to `true`; set `false` explicitly only to omit scheme metadata) */
	persistTokenScheme?: boolean
	/** Explicitly allow re-indexing rows whose persisted scheme changed without bumping `tokenVersion` (default: false -> throws ERR_REINDEX_VERSION_BUMP_REQUIRED) */
	allowSameVersionReindex?: boolean
	/** Select/re-index rows whose persisted token version matches any value in this list (even if envelope kid === targetKid) */
	staleTokenVersions?: Array<string | number | null | undefined>
	/** Re-index stale/missing blind-index tokens even if envelope kid === targetKid (default: true when version/versionTag/persistScheme/staleTokenVersions is set) */
	reindexStaleTokens?: boolean
	/** Maximum PBKDF2 iterations allowed during key derivation (default: 1,000,000) */
	maxAllowedIterations?: number
	/** Maximum distinct uncached PBKDF2 salt derivations permitted per batch (default: 5 in strict mode; queued up to safety cap in non-strict mode) */
	maxSaltDerivations?: number
	/** Whether to allow insecure KDF (kdf: 'none') under strict mode */
	allowInsecureKdf?: boolean
	/** Concurrency version field name on row (default: 'updatedAt') */
	versionField?: string
	/** Primary key extractor callback (defaults to (row) => row.id) */
	getRowId?: (row: TRow) => string | number
	/** Force re-encryption even if kid === targetKid (default: false) */
	force?: boolean
	/** Optional base AAD or contextual fields for AEAD binding */
	baseAad?: string
	aadFields?: string[]
	buildAad?: (row: TRow, fieldName: string) => string | Uint8Array | undefined
	/** Error handling strategy when decryption or processing of a row/field fails (default: 'abort' in reencryptBatch, 'record' in reencryptDataset) */
	onRowError?: 'abort' | 'skip' | 'record'
	/** Fail-fast on first row/field decryption or processing error (overrides onRowError when true; default: false in reencryptDataset) */
	abortOnError?: boolean
	/** Key derivation algorithm for string passphrases (default: 'pbkdf2') */
	kdf?: 'pbkdf2' | 'hkdf' | 'none'
	/** PBKDF2 iterations for string passphrases (default: 600,000) */
	kdfIterations?: number
	/** Optional salt for string passphrases (default: random 16 bytes per target key) */
	kdfSalt?: string | Uint8Array
	/** Force fresh PBKDF2 salt generation per row instead of sharing across batch/dataset */
	perRowSalt?: boolean
	/** Cancellation signal for cooperative abort */
	signal?: AbortSignal
	/** Strict mode: requires version field for CAS concurrency protection; fails if missing */
	strict?: boolean
	/** Verify authenticity of envelopes already claiming `targetKid` against `targetKey` (default: true) */
	verifyTargetKid?: boolean
	/** Attempt recovery using other keys in `keyring` when an envelope claiming `targetKid` fails `targetKey` authentication (default: false) */
	recoverForgedTargetKid?: boolean
	/** Explicitly allows legacy fallback decryption without AAD when an envelope omits AAD or sets `aad: false` in non-strict mode. Migrated envelopes are always re-encrypted with AAD binding (`aad: true`). Defaults to false. */
	allowUnboundAadFallback?: boolean
}

/**
 * Result returned by reencryptBatch.
 */
export interface IReencryptBatchResult<TRow = TDataRow> {
	rows: Array<{
		row: TRow
		id: string | number
		needsUpdate: boolean
		patch: Partial<TRow>
		expectedVersion: unknown
		updatedFields: string[]
		skippedFields: string[]
	}>
	scannedCount: number
	migratedCount: number
	skippedCount: number
	failedRows: Array<{ id: string | number; field: string; error: Error | string }>
	/** Whether batch execution was aborted early via AbortSignal */
	aborted?: boolean
}

/**
 * Universal orchestrator options for dataset re-encryption.
 */
export interface IReencryptDatasetOptions<TRow = TDataRow> extends IReencryptBatchOptions<TRow> {
	/** Size of each chunk fetched into memory (default: 100) */
	batchSize?: number
	/** Starting cursor for resuming an interrupted migration */
	cursor?: string | number
	/** Maximum retry attempts when an optimistic lock conflict occurs (default: 3) */
	maxRetries?: number
	/** Dry run mode: executes decryption and validation without committing writes */
	dryRun?: boolean
	/** Callback to fetch a batch of rows ordered by cursor/primary key */
	fetchBatch: (
		cursor: string | number | undefined,
		limit: number
	) => Promise<{ rows: TRow[]; nextCursor?: string | number; totalCount?: number }>
	/** Callback to persist updated row with optimistic lock verification. Returns false on conflict. */
	updateRow(
		rowId: string | number,
		patch: Partial<TRow>,
		expectedVersion: unknown
	): Promise<boolean>
	/** Callback to refetch a single conflicting record during optimistic concurrency retries */
	refetchRow?: (rowId: string | number) => Promise<TRow | null>
	/** Progress telemetry callback (can be async to persist checkpoints) */
	onProgress?: (progress: IMigrationProgress) => void | Promise<void>
	/** Cancellation signal for cooperative abort */
	signal?: AbortSignal
}

/**
 * Telemetry emitted by reencryptDataset during migration.
 */
export interface IMigrationProgress {
	scannedRows: number
	migratedRows: number
	skippedRows: number
	conflictRows: number
	failedRows?: number
	/** Unique identifiers of rows that encountered errors so far */
	failedRowIds?: Array<string | number>
	currentCursor?: string | number
	percentComplete?: number
	/** Persistent checkpoint payload */
	checkpoint?: {
		lastProcessedId: string | number | undefined
		count: number
	}
	lastProcessedId?: string | number
	count?: number
}

/**
 * Final execution report returned by reencryptDataset.
 */
export interface IMigrationSummary {
	success: boolean
	scannedRows: number
	migratedRows: number
	skippedRows: number
	conflictRows: number
	lastProcessedCursor?: string | number
	completed: boolean
	durationMs: number
	failedRows?: Array<{ id: string | number; field: string; error: Error | string }>
	/** Unique identifiers of rows that failed during migration */
	failedRowIds?: Array<string | number>
	/** Whether the migration was cancelled/aborted via AbortSignal */
	aborted?: boolean
}

/**
 * Configuration options for CSearchIndex.
 */
export interface ISearchIndexOptions extends INormalizeOptions {
	/**
	 * Minimum post-normalization character length before trigram substring pruning applies (default: 3; effective trigram floor: 3).
	 * Queries whose normalized length is shorter than this threshold stay candidates and are resolved via post-decryption verification.
	 */
	minSearchLength?: number
	/** Explicit opt-in list of fields for deterministic HMAC-SHA256 blind-index equality tokens */
	blindIndexFields?: string[]
	/** Explicit opt-in list of fields for HMAC-SHA256 trigram substring search tokens */
	trigramFields?: string[]
	rangeBuckets?: Record<string, TRangeBucketConfig>
	shadowBuckets?: Record<string, TRangeBucketConfig>
	/** Explicit opt-in to allow range bucketing on high-sensitivity fields */
	allowSensitiveBucket?: boolean
	/** Schema/configuration-driven range bucket security policy override */
	rangeBucketPolicy?: IRangeBucketPolicyOverride
	idKey?: string
	/**
	 * Whether to allow matching against unscoped legacy blind index tokens (without field domain separation).
	 * Defaults to false for security (prevents cross-field and equality-vs-trigram token collisions).
	 */
	allowLegacyUnscopedTokens?: boolean
	/**
	 * PBKDF2 iteration count for deriving the blind index HMAC key from string key material
	 * (default: 600,000 per OWASP; enforced within [1,000, maxAllowedIterations] without clamping).
	 * Edge/serverless runtimes such as Cloudflare Workers cap WebCrypto PBKDF2 at 100,000 iterations and require lowering this (e.g., 100_000).
	 */
	kdfIterations?: number
	/** Maximum allowable PBKDF2 iterations when deriving the blind index HMAC key (default: 1,000,000). */
	maxAllowedIterations?: number
	/** Optional schema or token version identifier */
	version?: string | number
	/** Optional version tag prefix for generated blind-index tokens */
	versionTag?: string | boolean
	/** Expected persisted token scheme identifier; validated against active normalization/scope options */
	expectedTokenScheme?: string | null
	/** Persisted token scheme identifier read from storage; validated fail-closed with ERR_BIDX_SCHEME_MISSING / ERR_BIDX_SCHEME_UNKNOWN / ERR_BIDX_SCHEME_MISMATCH */
	persistedTokenScheme?: string | null
	/**
	 * Explicit migration opt-out allowing precomputed blind-index/trigram tokens on encrypted rows
	 * that lack a `*_scheme` metadata column. Defaults to `false` (fail closed at query time with
	 * `ERR_BIDX_SCHEME_MISSING` pointing to `reencryptDataset` instead of silently returning empty results).
	 */
	allowUntaggedLegacyTokens?: boolean
	/**
	 * Maximum number of memoized HMAC tokens retained per cache (trigram and term caches are
	 * each bounded to this size; default: 16384; set to 0 to disable memoization).
	 */
	maxTokenCacheSize?: number
}

/**
 * Per-field search index entry stored for an indexed row.
 */
export interface ISearchIndexRowEntry {
	token: string
	trigrams: Set<string>
	bucket?: string
}

/**
 * Compact interned per-field search index entry storing integer token IDs instead of duplicated
 * 64-character hex token strings and per-row Set allocations.
 */
export interface ISearchIndexCompactEntry {
	tokenId: number
	trigramIds?: Uint32Array
	bucket?: string
	/** Deferred coded error thrown at query time when a precomputed equality token has a missing, unknown, or mismatched scheme/version tag */
	bidxSchemeError?: Error
	/** Deferred coded error thrown at query time when precomputed trigram tokens have a missing, unknown, or mismatched scheme/version tag */
	trigramSchemeError?: Error
}

/**
 * Minimal search-index capability shape inspected by pagination helpers when checking
 * whether an encrypted filter requires full plaintext decryption.
 */
export interface ISearchIndexFilterCapability {
	isFieldIndexed?: (field: string) => boolean
	isFieldTrigramIndexed?: (field: string) => boolean
	minSearchLength?: number
	options?: INormalizeOptions
}

/**
 * Evaluation context passed by CSearchIndex to searchIndexEvaluator helpers.
 */
export interface ISearchIndexEvalContext {
	options: ISearchIndexOptions
	minSearchLength: number
	indexedFields: Set<string>
	getEntry(row: TDataRow, field: string): ISearchIndexRowEntry | undefined
	getCompactEntry?: (row: TDataRow, field: string) => ISearchIndexCompactEntry | undefined
	getTokenId?: (token: string) => number
	getRowFieldValue(row: TDataRow, key: string): unknown
	isFieldBlindIndexed?: (field: string) => boolean
	isFieldTrigramIndexed?: (field: string) => boolean
	computeToken: (term: unknown, fieldOrOptions?: string | IBlindIndexOptions) => Promise<string>
	computeTrigramTokens: (term: unknown, fieldOrOptions?: string | IBlindIndexOptions) => Promise<Set<string>>
	resolveBucketsForRange: (
		operator: string,
		targetValue: unknown,
		fieldOrConfig: string | TRangeBucketConfig,
		knownBuckets?: Iterable<string>,
		fieldName?: string
	) => Set<string>
	getBucketsForField: (field: string) => Set<string>
}

/**
 * Resolved per-field normalization and token versioning spec used by `rewriteEncryptedFilters`.
 */
export interface IResolvedQueryVersionSpec {
	normalizeOpts: INormalizeOptions
	version?: string | number
	versionTag?: string | boolean
	allowLegacyUnscoped: boolean
}

/**
 * Generic record shape representing an unnormalized or shorthand filter AST node.
 */
export type TFilterAstRecord = Record<string, unknown>

/**
 * Output filter node union produced by `rewriteEncryptedFilters`.
 */
export type TRewrittenFilterNode = IDataFilter | TFilterAstRecord

/**
 * Per-field configuration entry accepted in `IEncryptedFilterRewriteOptions.fields`.
 */
export interface IRewritableFieldSpec {
	blindIndex?: IBlindIndexFieldConfig | IBlindIndexKeyring
	keyring?: IBlindIndexKeyring
	trigrams?: ITrigramFieldConfig | IBlindIndexKeyring
	trigramKeyring?: IBlindIndexKeyring
	trigramColumn?: string
	rangeBucket?: IRangeBucketFieldConfig | TRangeBucketConfig
	rangeBuckets?: IRangeBucketFieldConfig | TRangeBucketConfig
}

/**
 * Union of blind-index, trigram, or direct keyring configurations supported by query rewriters.
 */
export type TBlindIndexOrTrigramConfig =
	| IBlindIndexFieldConfig
	| ITrigramFieldConfig
	| IBlindIndexKeyring
