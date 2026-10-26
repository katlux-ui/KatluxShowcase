# [BUG-034] Showcase Server Plaintext Query Leak Contradicts "Zero Plaintext Over HTTP" Claim

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Major / Documentation & Showcase)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `apps/showcase`, Documentation / `datatable.vue`, `encryptedDataList.get.ts`
- **Related Files**: `apps/showcase/pages/components/datatable.vue:215, 223`, `apps/showcase/server/api/encryptedDataList.get.ts:21-22, 143, 177-181, 210`
- **Assignee**: Unassigned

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
   - Update the badge in `datatable.vue` to accurately reflect the architecture (e.g. `Server-Side Blind Indexing Demo` or `Encrypted at Rest`).
   - Clearly document the trust model: in true end-to-end zero-plaintext search, the client computes the blind index tokens locally using the client-held HMAC key before sending only token hashes to the server.
2. **Security Disclosure on Blind Index Leakage**:
   - Add honest security disclosures to the documentation:
     - Deterministic equality tokens leak full frequency distribution histograms (vulnerable to dictionary attacks on low-entropy fields like gender, marital status, or city).
     - Trigram tokens leak approximate length and character combinations.
     - Safe for high-entropy fields with dedicated index keys (email, SSN/tax ID, account number); unsafe for low-entropy enum fields.
