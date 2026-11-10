# [BUG-032] Trigram Substring Search False Positives & Short-Query False Negatives

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / Correctness)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CSearchIndex.ts`, `CFlatClientDataProvider.ts`, `CTreeClientDataProvider.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts`, `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`, `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts`
- **Assignee**: AI Agent
- **Completed At**: 2026-10-29T03:42:00+03:00

---

## Description

The trigram-based encrypted substring search implementation exhibited two correctness flaws:

1. **False Positives via Non-Contiguous Trigram Matches**:
   - A query searches for trigrams by set containment.
   - For example, querying `abcd` generates trigrams `["abc", "bcd"]`.
   - A row with value `"abcxyzbcd"` contains both trigrams (`"abc"` and `"bcd"`), so it matched as a candidate, even though `"abcd"` is not a substring of `"abcxyzbcd"`.
   - There was no secondary post-decryption plaintext verification stage on the client side to verify that `value.includes(query)`.

2. **False Negatives on Short Queries (1-2 Characters)**:
   - Trigram generation requires a minimum of 3 characters (`len >= 3`).
   - If a user types `al` into a search box looking for `"alice"`, 0 trigrams were generated, returning 0 candidate rows (false negative).

---

## Acceptance Criteria

1. **Two-Stage Plaintext Verification Filter**:
   - Once candidate encrypted rows are retrieved and decrypted, execute a secondary in-memory verification filter:
     `candidate.field.toLowerCase().includes(normalizedQuery)`
   - Filter out all false positives before presenting rows to the UI.
2. **Short Query Handling**:
   - For search queries shorter than 3 characters, either:
     - Fall back to post-decryption client-side linear scanning if the dataset is small / cached, OR
     - Explicitly document or configure `minSearchLength: 3` so UI components prevent submitting premature trigram queries.
3. **Automated Unit Tests**:
   - Add test cases in `CSearchIndex.spec.ts` demonstrating that false-positive candidates like `"abcxyzbcd"` are rejected when querying `"abcd"`.

---

## Resolution Details

1. **Two-Stage Plaintext Verification (`CSearchIndex.ts` & `CFlatClientDataProvider.ts`)**:
   - Added secondary in-memory verification inside `CSearchIndex.evaluateField` and `_compileEvaluator`: whenever a row field is available in plaintext (e.g. In memory, in unit tests, or post-decryption), `normalizeIndexTerm(rawVal).includes(normQuery)` is executed to strictly eliminate non-contiguous false positives such as `"abcxyzbcd"` matching `"abcd"`.
   - Implemented `verifyDecryptedRows<T>(rows: T[], filter: IDataFilter | any): T[]` and `verifyDecryptedRow(row: any, filter: IDataFilter | any): boolean` on `CSearchIndex`.
   - Updated `CFlatClientDataProvider.loadPageData` to run `verifyDecryptedRows` on decrypted rows before assigning `this.pageData`, preventing false-positive rows from ever being rendered in the UI.

2. **Short Query Handling & `minSearchLength` Configuration**:
   - Configured `public minSearchLength: number = 3` on `CSearchIndex`, configurable via constructor options (`options?.minSearchLength`).
   - Extended `IProviderEncryptionOptions` in `services/EncryptionProvider/types/context.ts` and `AEncryptedClientProvider.ts` to expose `minSearchLength?: number`.
   - For queries shorter than `minSearchLength` (< 3 characters, e.g. `"al"` or `"a"`):
     - Ciphertext rows pass through as candidates to the decryption stage without premature trigram exclusion (preventing statistical unigram frequency leakage).
     - Decrypted / plaintext rows are linearly scanned and verified using `normalizeIndexTerm(rawVal).includes(normQuery)`.
     - Completely eliminated false negatives on short search terms.

3. **Automated Unit & Integration Tests**:
   - Added tests in `CSearchIndex.spec.ts` proving that false-positive candidates like `"abcxyzbcd"` are rejected when querying `"abcd"` via both `createFilterEvaluator` and `evaluateField` (18/18 passed).
   - Added short query unit tests in `CSearchIndex.spec.ts` proving that 1- and 2-character queries match rows like `"Alice"` without false negatives.
   - Added integration test in `CFlatClientDataProvider.encryption.spec.ts` verifying end-to-end false-positive elimination and short-query fallback on encrypted data (12/12 passed).
   - Verified that all 42 test suites across `packages/katlux-providers` (624/624 tests) pass.
