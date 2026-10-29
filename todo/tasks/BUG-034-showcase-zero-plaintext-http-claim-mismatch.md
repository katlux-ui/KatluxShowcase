# [BUG-034] Showcase Server Plaintext Query Leak Contradicts "Zero Plaintext Over HTTP" Claim

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / Documentation & Showcase)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `apps/showcase`, Documentation / `datatable.vue`, `encryptedDataList.get.ts`
- **Related Files**: `apps/showcase/pages/components/datatable.vue`, `apps/showcase/server/api/encryptedDataList.get.ts`, `apps/showcase/pages/providers/request/encryption.vue`
- **Assignee**: Completed

---

## Description

The showcase datatable demo displays a prominent badge:
`Wire Transport: Zero Plaintext Over HTTP` (`datatable.vue:223`).

However, inspecting the actual network interaction in `encryptedDataList.get.ts`:
1. The search term is sent by the browser over HTTP as a raw plaintext query string parameter (`?query=john`).
2. The server endpoint receives the plaintext search term, uses it directly in server cache keys, and computes the HMAC-SHA256 blind index on the server side using the HMAC key held in server memory.
3. The server holds both the data decryption key and the HMAC search key.

While computing tokens on the server is acceptable for a simplified demonstration, claiming "Zero Plaintext Over HTTP" is factually inaccurate because the client transmits the search term in plaintext over HTTP to the server.

---

## Acceptance Criteria

1. **Clarify Marketing / Showcase Claims**:
   - [x] Update the badge in `datatable.vue` to accurately reflect the architecture (`Architecture: Server-Side Blind Indexing Demo`).
   - [x] Clearly document the trust model: in true end-to-end zero-plaintext search, the client computes the blind index tokens locally using the client-held HMAC key before sending only token hashes to the server (`rewriteEncryptedFilters`).
2. **Security Disclosure on Blind Index Leakage**:
   - [x] Add honest security disclosures to the documentation across `datatable.vue`, `encryption.vue`, `encryptedDataList.get.ts`, `encryption-threat-model.md`, and `encryption-field-level.md`:
     - Deterministic equality tokens leak full frequency distribution histograms (vulnerable to dictionary attacks on low-entropy fields like gender, marital status, or city).
     - Trigram tokens leak approximate length and character combinations.
     - Safe for high-entropy fields with dedicated index keys (email, SSN/tax ID, account number); unsafe for low-entropy enum fields.

---

## Resolution Details

1. **Showcase UI & Marketing Claims Clarified**:
   - Updated badge in `apps/showcase/pages/components/datatable.vue` from `Wire Transport: Zero Plaintext Over HTTP` to `Architecture: Server-Side Blind Indexing Demo`.
   - Added interactive `.disclosure-card` in `datatable.vue` detailing the server-side vs. client-side trust model and security disclosures.
   - Updated inline code comments in `ShowcaseViewer` code sample.
2. **Endpoint Architecture & Trust Model Documented**:
   - Added architectural trust model notice and leakage disclosures to header comments in `apps/showcase/server/api/encryptedDataList.get.ts`.
3. **Comprehensive Showcase & Skill Documentation**:
   - Added dedicated `KPanel` for Blind Indexing Trust Model & Security Disclosures in `apps/showcase/pages/providers/request/encryption.vue`.
   - Added Section 6 to `.agents/skills/katlux-providers/providers/encryption-threat-model.md`.
   - Expanded Section 5.3 in `.agents/skills/katlux-providers/providers/encryption-field-level.md`.
4. **Automated Regression Verification**:
   - Added assertions to `tests/pages/components/datatable.test.ts` verifying absence of misleading "Zero Plaintext Over HTTP" claim and presence of updated architecture badge and disclosure card.
   - Verified with `npm run ai:test` (227 suites, 1642 tests passing).
