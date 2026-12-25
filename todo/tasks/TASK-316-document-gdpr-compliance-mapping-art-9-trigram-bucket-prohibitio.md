# [TASK-316] Document GDPR compliance mapping, Art. 9 trigram/bucket prohibitions, and client HMAC oracle boundaries (docs, skills, MCP)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: docs (`apps/showcase/pages/**`, `packages/katlux-mcp-helper/**`, `.agents/skills/**`)
- **Type**: `Documentation`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T22:43:59.312Z

---

## 1. Objective

While Katlux already enforces opt-in searchable encryption toggles and warns against low-cardinality blind indexing, developers and AI agents evaluating GDPR compliance need explicit disclosures on three remaining cryptographic and regulatory boundaries: (1) per-row `_trigrams` arrays leak approximate length and character co-occurrence graphs, enabling statistical reconstruction against auxiliary population datasets (e.g. employee or voter directories) in a leaked database dump without `hmacKey` — making trigrams and shadow buckets unsuitable for GDPR Article 9 special-category data (medical, biometric, political, religious, criminal records); (2) in client-side zero-knowledge search (`rewriteEncryptedFilters`), every authorized tenant user's browser session holds or can invoke `hmacKey` as an HMAC oracle (relevant for multi-user insider threat modeling and XSS, even with `extractable: false` `CryptoKey`s); and (3) how each Katlux storage mode maps to GDPR Art. 32 (pseudonymisation vs encryption), Art. 34(3)(a) (breach notification safe harbor), and Art. 17 (crypto-shredding immutable backups via `CKeyManager` wrapped ADEKs).

---

## 2. Scope & Requirements

- Document auxiliary-dataset trigram graph/co-occurrence reconstruction risks and add an explicit prohibition against enabling `trigramFields` or `rangeBuckets` on GDPR Article 9 special-category data (recommend pure unindexed `AES-256-GCM`).
- Document the multi-user client-side `hmacKey` oracle boundary (insider enumeration if a tenant user also obtains ciphertext/API access, XSS oracle access to non-extractable `CryptoKey`s during active sessions, and web-origin JS bundle integrity assumptions).
- Add a concise GDPR compliance posture table covering Art. 32 security of processing, Art. 34(3)(a) breach-notification exemption criteria, why `_bidx` tokens remain pseudonymised personal data rather than anonymous data under EDPB guidance, and how per-tenant/per-user ADEK wrapping (`CKeyManager`) enables Art. 17 crypto-shredding of backups.
- Update affected showcase documentation pages under `apps/showcase/pages/**`.
- Update affected MCP helper manifests under `packages/katlux-mcp-helper/**` and rebuild generated data with `npm --workspace=@katlux/mcp-helper run build:manifests`.
- Update affected skill files under `.agents/skills/katlux-providers/**` (`encryption-threat-model.md`, `encryption-searchable.md`, `encryption.md`).
- Do not mention internal task, bug, debt, or RFC IDs in any public documentation, manifest, skill, or test file.

---

## 3. Acceptance Criteria

- [ ] Showcase encryption documentation pages, MCP manifests, and skill files warn against enabling `trigramFields` or `rangeBuckets` on GDPR Art. 9 special-category data and explain auxiliary-dataset trigram reconstruction risks
- [ ] Showcase pages, skill files, and MCP manifests explain the multi-user client-held `hmacKey` query-oracle boundary (including non-extractable `CryptoKey` XSS session use) and web-origin JS trust boundary
- [ ] Showcase pages, skill files, and MCP manifests include a clear GDPR compliance mapping (Art. 32, Art. 34(3)(a) breach-notification safe harbor, pseudonymisation status of `_bidx`, and Art. 17 crypto-shredding via `CKeyManager` wrapped ADEKs)
- [ ] MCP helper manifests are updated and rebuilt cleanly via `npm --workspace=@katlux/mcp-helper run build:manifests`
- [ ] No internal task, bug, debt, or RFC IDs appear in any public documentation, manifest, skill, or test file, and `npm run ai:check` passes
