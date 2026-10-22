/**
 * Lifecycle status for blind-index HMAC keys in a multi-KID keyring.
 */
export type TBlindIndexKeyStatus = 'active' | 'search-only' | 'retired'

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
 * Abstract persistence filter clause emitted by rewriteEncryptedFilters.
 */
export interface IAbstractPersistenceClause {
	/** Target column name (e.g. 'email_bidx') */
	column: string
	/** Abstract operator ('in' or 'notIn') */
	op: 'in' | 'notIn' | 'eq' | 'neq' | 'raw'
	/** Candidate values / token list */
	values: string[] | any[]
}

/**
 * Supported SQL / persistence dialects for query rendering.
 */
export type TPersistenceDialect = 'postgres' | 'postgresql' | 'sqlite' | 'mysql'

/**
 * Blind-index field configuration options.
 */
export interface IBlindIndexFieldConfig {
	/** Custom target persistence column name (defaults to `${fieldName}_bidx`) */
	column?: string
	/** Blind index keyring */
	keyring: IBlindIndexKeyring
}

/**
 * Options for rewriteEncryptedFilters.
 */
export interface IEncryptedFilterRewriteOptions {
	/** Map of field names to their blind-index column configuration or keyring */
	blindIndexFields?: Record<string, IBlindIndexFieldConfig | IBlindIndexKeyring>
	/** Maximum allowable candidate tokens across all expanded values (defaults to 500) */
	maxCandidateTokens?: number
	/** Target database dialect for SQL clause rendering (defaults to 'postgres') */
	dialect?: TPersistenceDialect
	/** Parameter index offset for parameterized queries (defaults to 1) */
	paramOffset?: number
	/** Maximum parameter limit before chunking (defaults: SQLite 999, MySQL 65535, Postgres unlimited) */
	maxParametersPerClause?: number
}

/**
 * Rendered SQL fragment with parameterized bindings.
 */
export interface IRenderedSqlClause {
	sql: string
	params: any[]
}

/**
 * Result returned by rewriteEncryptedFilters.
 */
export interface IRewrittenPersistenceQuery {
	/** Abstract dialect-agnostic persistence clauses */
	clauses: IAbstractPersistenceClause[]
	/** Total candidate tokens generated across all filters */
	totalCandidateTokens: number
	/** Formats the abstract clauses into a dialect-specific SQL string and parameter array */
	format(
		dialect?: TPersistenceDialect,
		options?: { paramOffset?: number; maxParametersPerClause?: number }
	): IRenderedSqlClause
}

/**
 * Options for reencryptBatch.
 */
export interface IReencryptBatchOptions<TRow = any> {
	/** Target Key Identifier to migrate payloads to */
	targetKid: string
	/** Keyring containing source keys and target key */
	keyring: Record<string, CryptoKey | string | Uint8Array | (() => Promise<CryptoKey>)>
	/** Model fields containing IEncryptedPayload envelopes */
	encryptedFields: string[]
	/** Optional blind index configuration for sensitive fields */
	blindIndex?: {
		fields: string[]
		keyring: IBlindIndexKeyring
		/** Optional mapping from field name to persistence column name (defaults to `${fieldName}_bidx`) */
		columnMap?: Record<string, string>
	}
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
	/** Progress telemetry callback */
	onProgress?: (progress: IMigrationProgress) => void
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
	currentCursor?: string | number
	percentComplete?: number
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
}
