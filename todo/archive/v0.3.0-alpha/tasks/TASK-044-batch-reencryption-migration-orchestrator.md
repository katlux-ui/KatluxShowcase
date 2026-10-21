# [TASK-044] @katlux/providers: Pluggable Batch Re-Encryption & Key Migration Orchestrator

- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `reencryptDataset`, `reencryptBatch`
- **Depends On**: `[TASK-039]` (Blind index keyring and write token generation)
- **Assignee**: AI Agent
- **Completed**: 2026-10-21

---

## Description

Implement a storage-agnostic, memory-bounded batch re-encryption and migration orchestrator in `@katlux/providers`.

When rotating data encryption keys (e.g., retiring `v1` in favor of `v2`) or rotating HMAC blind index keys, rows already in persistence retain old ciphertext envelopes and deprecated blind index tokens until rewritten. 

To complete key deprecation without service downtime, data loss, or out-of-memory crashes on large tables, `@katlux/providers` provides:
1. **Zero Database Coupling**: Pure adapter interface where the host application supplies simple `fetchBatch` and `updateRow` callbacks (compatible with Drizzle, Kysely, Prisma, TypeORM, Mongo, or REST APIs).
2. **Selective Migration & Idempotency**: Automatically inspects envelope headers and skips fields or records that already match `targetKid`, eliminating redundant cryptographic operations and writes.
3. **Optimistic Concurrency Protection**: Employs optimistic locking on a version/timestamp field (`updatedAt`, `version`) to ensure concurrent user edits are never overwritten by the migration runner.
4. **Bounded Memory & Resumability**: Cursor-based chunking processes data in discrete batches (`batchSize: 100`), returning serialized cursors and progress telemetry so long-running migrations can be safely paused and resumed.

> [!NOTE]
> This utility is designed for **data payload migration** (e.g., database records, documents). User password changes do **not** use this orchestrator; password changes only re-encrypt the user's two private key envelopes via `TASK-037` (`CKeyManager.rekeyUserKeypair`).

---

## Acceptance Criteria

### 1. Adapter Contract & Options
- [x] Define universal orchestrator options:
  ```ts
  export interface IReencryptDatasetOptions<TRow = any> {
    /** Target Key Identifier to migrate payloads to */
    targetKid: string
    /** Keyring containing source keys and target key */
    keyring: Record<string, CryptoKey | (() => Promise<CryptoKey>)>
    /** Model fields containing IEncryptedPayload envelopes */
    encryptedFields: string[]
    /** Optional blind index configuration for sensitive fields */
    blindIndex?: {
      fields: string[]
      keyring: IBlindIndexKeyring
    }
    /** Size of each chunk fetched into memory (default: 100) */
    batchSize?: number
    /** Starting cursor for resuming an interrupted migration */
    cursor?: string | number
    /** Concurrency version field name on row (default: 'updatedAt') */
    versionField?: string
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
    /** Primary key extractor callback (defaults to (row) => row.id) */
    getRowId?: (row: TRow) => string | number
    /** Progress telemetry callback */
    onProgress?: (progress: IMigrationProgress) => void
  }

  export interface IMigrationProgress {
    scannedRows: number
    migratedRows: number
    skippedRows: number
    conflictRows: number
    currentCursor?: string | number
    percentComplete?: number
  }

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
  ```

### 2. Selective Field Processing & Blind Index Updates
- [x] Implement `reencryptBatch(rows, options)`:
  - For each row, inspects fields in `encryptedFields`.
  - If field is not an envelope or already has `kid === targetKid`, marks as skipped.
  - Decrypts envelope using appropriate key from `keyring` matching envelope's `kid`.
  - Re-encrypts with `targetKid` key using a fresh cryptographically random 96-bit IV.
  - Recomputes contextual AAD (if AAD template or extractor was configured).
  - If field is listed in `blindIndex.fields`, computes new write token using `CKeyManager.computeWriteBlindIndex` and writes to `<field>_bidx`.
  - Zeroes intermediate plaintext buffers immediately after encryption.

### 3. Concurrency, Retries & State Resumability
- [x] Implement `reencryptDataset(options)`:
  - Pulls rows via `fetchBatch` using cursor pagination.
  - Processes each batch through `reencryptBatch`.
  - Commits updates via `updateRow(id, patch, expectedVersion)`.
  - If `updateRow` returns `false` (record was updated concurrently):
    - Refetches the single conflicting record.
    - If the record still requires migration, re-applies re-encryption against the new version and retries up to `maxRetries`.
    - If retry budget exhausted, logs conflict in progress summary and proceeds without failing the entire batch.
  - Respects `signal?: AbortSignal` to allow graceful shutdown without corrupting migration state.
  - Emits `onProgress` updates after every batch.

### 4. Dry-Run Mode
- [x] If `dryRun: true`, runs through batches, decodes headers, performs trial decryption and candidate re-encryption, validates key availability across all rows, but never invokes `updateRow`.
- [x] Generates migration preview detailing how many rows require updates and flags any missing historical keys before touching persistent storage.

---

## Verification

- [x] Idempotency test: Running migration on an already migrated dataset results in 0 row updates and 100% skipped count.
- [x] Concurrency test: Simulating concurrent row updates triggers retry; succeeds when re-applied to fresh row version.
- [x] Memory ceiling test: Processing 10,000 mock rows with `batchSize: 50` processes in 200 iterations with flat memory footprint.
- [x] Blind index update test: Re-encrypting customer table updates `email` envelope to `targetKid` and updates `email_bidx` to token from active HMAC key.
- [x] Resumption test: Canceling mid-stream via `AbortSignal` returns `lastProcessedCursor`; resuming with that cursor processes remainder without re-processing earlier rows.
- [x] Dry-run test: `dryRun: true` returns correct summary and never calls `updateRow`.
