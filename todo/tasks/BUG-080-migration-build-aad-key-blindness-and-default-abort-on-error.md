# BUG-080: Migration Tool (`reencryptDataset`): `buildAadString` Primary Key Blindness (Only `id`/`_id`) & Default Abort on First Decryption Error

| Metadata | Details |
| :--- | :--- |
| **Status** | `Open` |
| **Priority** | `P0` (Data Migration Integrity & Defect) |
| **Package** | `@katlux/providers` |
| **Subsystem** | Dataset Migration & Rekeying (`reencryptDataset`, `reencryptBatch`) |
| **Affected Files** | `packages/katlux-providers/services/EncryptionProvider/reencryptDataset.ts`<br>`packages/katlux-providers/services/EncryptionProvider/types/search.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External audit of the dataset migration tool (`reencryptDataset` / `reencryptBatch`) revealed two critical defects in production batch rekeying:

1. **`buildAadString` Primary Key Blindness (`reencryptDataset.ts:24-37`)**:
   - In `reencryptDataset.ts`:
     ```typescript
     function buildAadString(
         row: any,
         field: string,
         baseAad?: string,
         aadFields?: string[],
         recordId?: string | number
     ): string {
         const base = baseAad || ''
         let recId = ''
         if (row && typeof row === 'object' && (row.id !== undefined || row._id !== undefined)) {
             recId = String(row.id ?? row._id)
         } else if (recordId !== undefined && recordId !== null && recordId !== '') {
             recId = String(recordId)
         }
         ...
     ```
   - In contrast, `reencryptDataset` defines `getRowId` as:
     ```typescript
     const getRowId = options.getRowId ?? ((r: any) => {
         if (r && typeof r === 'object') {
             if (r.id !== undefined) return r.id
             if (r._id !== undefined) return r._id
             if (r.uuid !== undefined) return r.uuid
             if (r.key !== undefined) return r.key
         }
     })
     ```
   - When a dataset utilizes standard alternative primary key names (`uuid`, `key`, `code`, `pk`) or supplies a custom `options.getRowId` function, `buildAadString` ignores it.
   - If `buildAadString` is evaluated on records keyed by anything other than `id` or `_id`, `recordPart` resolves to empty string (`recId = ''`).
   - Consequently, when re-encrypting records that were originally encrypted with record-bound AAD using their actual primary key, decryption fails with authentication tag mismatch, or re-encryption generates an un-bound envelope.

2. **Default Abort on First Decryption Failure Halts Whole Migration (`reencryptDataset.ts:397-402, 466-473`)**:
   - In `reencryptBatch`:
     ```typescript
     } catch (err: any) {
         if (options.onRowError === 'skip' || options.onRowError === 'record') {
             console.warn(err.message || err)
             failedRows.push({ id: rowId, field, error: err })
             skippedFields.push(field)
             continue
         }
         throw err // Default when onRowError is undefined!
     }
     ```
   - By default (`options.onRowError` is undefined), if even a single record out of 100,000 contains corrupted ciphertext, an obsolete key, or a mismatched AAD, `reencryptBatch` throws an uncaught error.
   - This aborts the entire migration run mid-way, leaves the dataset in a partially migrated state with mixed keys, and prevents the operator from receiving a structured `failedRows` error report to remediate the isolated failure.

---

## 2. Root Cause Analysis

- **Inconsistent Primary Key Resolution**:
  - `buildAadString` was implemented as a private helper without access to `options.getRowId`, falling back to hardcoded `row.id ?? row._id`.
- **Dangerous Default Error Policy**:
  - `onRowError` default behavior was set to fail-fast (`throw err`), which is appropriate for unit tests but disastrous for large-scale production dataset migrations where corrupt or orphaned rows must be logged and quarantined without stopping the batch process.

---

## 3. Required Remediation

1. **Unify Primary Key Extraction in `buildAadString`**:
   - Update `buildAadString` to accept `getRowId` or prioritize `recordId` / custom primary key resolution:
     ```typescript
     let recId = recordId !== undefined && recordId !== null && recordId !== ''
         ? String(recordId)
         : (getRowId ? String(getRowId(row) ?? '') : (row?.id ?? row?._id ?? row?.uuid ?? row?.key ?? ''))
     ```
   - Ensure `reencryptBatch` passes `rowId` consistently to all AAD construction paths.
2. **Safe Migration Defaults in `reencryptDataset`**:
   - Default `onRowError` in `reencryptDataset` to `'record'` so that individual row failures are captured in `failedRows` within `IMigrationSummary`.
   - Provide an explicit option `abortOnError: true` for operators who strictly require fail-fast semantics.
   - Ensure progress callbacks and summary reports clearly highlight total errors, skipped rows, and failed row identifiers.

---

## 4. Acceptance Criteria

- [ ] Rows with `uuid`, `key`, or custom `options.getRowId` correctly bind record ID into contextual AAD in `buildAadString`.
- [ ] Running `reencryptDataset` on a dataset containing corrupted rows logs failures into `failedRows` without aborting the entire migration by default.
- [ ] `IMigrationSummary` correctly reports `failedRows`, `migratedRows`, and `skippedRows`.
- [ ] Unit tests in `reencryptDataset.spec.ts` verify non-standard primary keys and resilient error handling.

