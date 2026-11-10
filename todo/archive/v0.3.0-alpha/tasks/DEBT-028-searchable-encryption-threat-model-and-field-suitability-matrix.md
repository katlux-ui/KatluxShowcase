# [DEBT-028] Searchable Encryption Threat Model Documentation, Field Suitability Matrix & `autoAiReference` Documentation

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / Documentation & Threat Model)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers`, `@katlux/toolkit`, `apps/showcase`
- **Related Files**: `apps/showcase/pages/encryption.vue`, `apps/showcase/pages/providers/request/encryption.vue`, `apps/showcase/pages/providers/encryption/blind-index-search.vue`, `.agents/skills/katlux-providers/providers/encryption-searchable.md`, `packages/katlux-toolkit/src/module.ts`
- **Assignee**: AI Agent

---

## Description

The security audit emphasized that searchable encryption documentation currently overpromises and lacks clear threat modeling:

1. **Threat Model & Cryptographic Tradeoffs**:
   - Blind indexing (HMAC-based deterministic equality and trigram sets) inherently leaks equality and frequency distributions to anyone observing the encrypted index or query tokens.
   - For low-cardinality columns (e.g. `gender`, `status`, `country`), deterministic tokens can be mapped back to plaintext through simple frequency analysis.
   - Documentation must state the threat model honestly: blind index is suitable for high-entropy fields (e.g. `ssn`, `tax_id`, `email`, `phone_number`), but actively discouraged for low-entropy fields.

2. **Field Suitability Matrix ("Hangi Alanlar İçin?")**:
   - Provide a clear, structured table explaining when to use:
     - Plaintext / Unencrypted (public data, low sensitivity)
     - Standard AES-256-GCM Envelope Encryption (high sensitivity, no search needed)
     - Blind Index Equality Token (high entropy, exact match queries: `email`, `taxId`)
     - Trigram Substring Search (high entropy text fields requiring partial search)
     - Shadow Bucketing / Range Tokens (numeric ranges, dates)

3. **`autoAiReference` Configuration Documentation**:
   - Document the newly introduced `autoAiReference` option in `@katlux/toolkit` module options (`nuxt.config.ts`), explaining that it defaults to `false` to prevent unprompted file generation in user repositories.

---

## Acceptance Criteria

1. **Documentation Realignment in Showcase & Skills**:
   - Update `apps/showcase/pages/encryption.vue` and `.agents/skills/katlux-providers/providers/encryption-searchable.md` to incorporate the Field Suitability Matrix and threat model warnings.
2. **Low-Cardinality & Frequency Leakage Disclaimers**:
   - Add explicit guidance warning developers against indexing boolean, enum, or low-cardinality fields with blind index.
3. **Module Option Documentation**:
   - Document `autoAiReference: false` in toolkit module configuration guides.

---

## Verification & Resolution Summary

- **Field Suitability Matrix & Threat Model Integration**:
  - Authored `.agents/skills/katlux-providers/providers/encryption-searchable.md` with full architectural threat model, mathematical equality leakage, and structured matrix.
  - Updated `.agents/skills/katlux-providers/providers/encryption-threat-model.md` and `encryption-field-level.md` with the Field Suitability Matrix, low-cardinality frequency analysis attack details, and minimum cardinality thresholds ($>1,000$ distinct values).
  - Linked `encryption-searchable.md` in `.agents/skills/katlux-providers/providers/encryption.md` and `katlux-providers/SKILL.md`.
- **Showcase Integration**:
  - Created `apps/showcase/pages/encryption.vue` with redirect to `/providers/request/encryption`.
  - Added "Field Suitability & Threat Model" tab and updated "Blind Indexing Trust Model & Security Disclosures" in `apps/showcase/pages/providers/request/encryption.vue`.
  - Added "Field Suitability Matrix & Threat Model" tab and critical warnings to `apps/showcase/pages/providers/encryption/blind-index-search.vue`.
- **`autoAiReference` Documentation**:
  - Documented `katluxToolkit.autoAiReference` in `.agents/skills/katlux-config/SKILL.md` under `nuxt.config.ts` configuration options, explaining how to set it to `false` to disable unprompted skill sync.
- **Verification**:
  - Ran `npm run ai:test -- tests/pages/providers.test.ts` (100% passing).
  - Ran `npm run ai:check` (0 errors).
