# [BUG-032] Trigram Substring Search False Positives & Short-Query False Negatives

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Major / Correctness)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CSearchIndex.ts`, `CFlatClientDataProvider.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts:21-23`, `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts:220-230`
- **Assignee**: Unassigned

---

## Description

The trigram-based encrypted substring search implementation exhibits two correctness flaws:

1. **False Positives via Non-Contiguous Trigram Matches**:
   - A query searches for trigrams by set containment.
   - For example, querying `abcd` generates trigrams `["abc", "bcd"]`.
   - A row with value `"abcxyzbcd"` contains both trigrams (`"abc"` and `"bcd"`), so it matches as a candidate, even though `"abcd"` is not a substring of `"abcxyzbcd"`.
   - There is no secondary post-decryption plaintext verification stage on the client side to verify that `value.includes(query)`.

2. **False Negatives on Short Queries (1-2 Characters)**:
   - Trigram generation requires a minimum of 3 characters (`len >= 3`).
   - If a user types `al` into a search box looking for `"alice"`, 0 trigrams are generated, returning 0 candidate rows (false negative).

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
