/**
 * Lifecycle status for blind-index HMAC keys in a multi-KID keyring.
 */
export type TBlindIndexKeyStatus = 'active' | 'search-only' | 'retired'

/**
 * Date bucketing granularity options for shadow range buckets.
 */
export type TDateBucketGranularity = 'year' | 'quarter' | 'month' | 'week' | 'day'

/**
 * Configuration for date/timestamp shadow range bucketing.
 */
export interface IDateRangeBucketConfig {
	type: 'date'
	granularity?: TDateBucketGranularity
	minDate?: Date | string | number
	maxDate?: Date | string | number
}

/**
 * Configuration for stepped numeric shadow range bucketing.
 */
export interface ISteppedRangeBucketConfig {
	type: 'stepped'
	step: number
	min?: number
	max?: number
	ceiling?: number
	floor?: number
}

/**
 * Configuration for tier / threshold numeric shadow range bucketing.
 */
export interface ITierRangeBucketConfig {
	type: 'tier' | 'threshold'
	thresholds: number[]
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

import type { IDataFilter } from '../../types/filter'

/**
 * Blind-index field configuration options.
 */
export interface IBlindIndexFieldConfig {
	/** Custom target persistence column name (defaults to `${fieldName}_bidx`) */
	column?: string
	/** Optional custom trigram column name (defaults to `${fieldName}_trigrams`) */
	trigramColumn?: string
	/** Blind index keyring */
	keyring: IBlindIndexKeyring
}

/**
 * Trigram substring search field configuration options.
 */
export interface ITrigramFieldConfig {
	/** Custom target persistence column name (defaults to `${fieldName}_trigrams`) */
	column?: string
	/** Blind index keyring */
	keyring: IBlindIndexKeyring
}

/**
 * Range bucket persistence field configuration options.
 */
export interface IRangeBucketFieldConfig {
	/** Custom target persistence column name (defaults to `${fieldName}_bucket`) */
	column?: string
	/** Range bucketing configuration ('date', 'stepped', or 'tier') */
	config: TRangeBucketConfig
}

import type { INormalizeOptions } from '../../utils/normalization'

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
	/** Optional normalization options override */
	normalizeOptions?: INormalizeOptions
	/** Generic fields map that may contain blindIndex, trigrams, and rangeBuckets */
	fields?: Record<string, any>
}

/**
 * Result returned by rewriteEncryptedFilters.
 */
export interface IRewrittenEncryptedFilters {
	/** Transformed filter or array of filters with expanded blind-index candidate tokens */
	filters: IDataFilter | IDataFilter[]
	/** Total candidate tokens generated across all filters */
	totalCandidateTokens: number
}

/**
 * Alias for IRewrittenEncryptedFilters for backward compatibility.
 */
export type IRewrittenPersistenceQuery = IRewrittenEncryptedFilters

/**
 * Options for reencryptBatch.
 */
export interface IReencryptBatchOptions<TRow = any> extends INormalizeOptions {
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
		/** Enable cryptographic domain separation for blind index tokens */
		domainSeparation?: boolean
		/** Optional normalization locale */
		locale?: string
		/** Optional normalization ASCII folding */
		asciiFold?: boolean
		/** Optional custom normalizer */
		normalizer?: (value: string) => string
		/** Optional schema or token version identifier */
		version?: string | number
		/** Optional version tag prefix for regenerated tokens */
		versionTag?: string | boolean
		/** Optional column name for version metadata (defaults to `${bidxCol}_version`) */
		versionColumn?: string
		/** Optional mapping from field name to version column name */
		versionColumnMap?: Record<string, string>
	}
	/** Optional normalization options override */
	normalizeOptions?: INormalizeOptions
	/** Optional schema or token version identifier for regenerated blind index tokens */
	tokenVersion?: string | number
	/** Optional version tag prefix for regenerated blind index tokens */
	versionTag?: string | boolean
	/** Maximum PBKDF2 iterations allowed during key derivation (default: 1,000,000) */
	maxAllowedIterations?: number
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
	/** PBKDF2 iterations for string passphrases (default: 310,000) */
	kdfIterations?: number
	/** Optional salt for string passphrases (default: random 16 bytes per target key) */
	kdfSalt?: string | Uint8Array
	/** Force fresh PBKDF2 salt generation per row instead of sharing across batch/dataset */
	perRowSalt?: boolean
	/** Cancellation signal for cooperative abort */
	signal?: AbortSignal
	/** Strict mode: requires version field for CAS concurrency protection; fails if missing */
	strict?: boolean
}

/**
 * Result returned by reencryptBatch.
 */
export interface IReencryptBatchResult<TRow = any> {
	rows: Array<{
		row: TRow
		id: string | number
		needsUpdate: boolean
		patch: Partial<TRow>
		expectedVersion: any
		updatedFields: string[]
		skippedFields: string[]
	}>
	scannedCount: number
	migratedCount: number
	skippedCount: number
	failedRows: Array<{ id: any; field: string; error: Error | string }>
	/** Whether batch execution was aborted early via AbortSignal */
	aborted?: boolean
}

/**
 * Universal orchestrator options for dataset re-encryption.
 */
export interface IReencryptDatasetOptions<TRow = any> extends IReencryptBatchOptions<TRow> {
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
	updateRow: (
		rowId: string | number,
		patch: Partial<TRow>,
		expectedVersion: any
	) => Promise<boolean>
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
	failedRowIds?: any[]
	currentCursor?: string | number
	percentComplete?: number
	/** Persistent checkpoint payload */
	checkpoint?: {
		lastProcessedId: any
		count: number
	}
	lastProcessedId?: any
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
	failedRows?: Array<{ id: any; field: string; error: Error | string }>
	/** Unique identifiers of rows that failed during migration */
	failedRowIds?: any[]
	/** Whether the migration was cancelled/aborted via AbortSignal */
	aborted?: boolean
}
