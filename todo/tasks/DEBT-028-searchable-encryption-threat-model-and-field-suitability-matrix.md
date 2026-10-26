# [DEBT-028] Searchable Encryption Threat Model Documentation, Field Suitability Matrix & `autoAiReference` Documentation

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium / Documentation & Threat Model)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers`, `@katlux/toolkit`, `apps/showcase`
- **Related Files**: `apps/showcase/pages/encryption.vue`, `.agents/skills/katlux-providers/providers/encryption-searchable.md`, `packages/katlux-toolkit/src/module.ts`
- **Assignee**: Unassigned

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
