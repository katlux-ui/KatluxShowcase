# [DEBT-022] Centralize & Sanitize Hardcoded Secret Passphrases Across Showcase Component Pages and Skill Documentation

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low / Security Hygiene & Clean Code)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `apps/showcase`, `.agents/skills`
- **Related Files**: `apps/showcase/pages/components/*.vue`, `apps/showcase/pages/encryption.vue:219`, `apps/showcase/components/CKeyManager.vue:61`, `apps/showcase/components/CWebCryptoAESCBCProvider.vue:25`, `.agents/skills/katlux-providers/providers/encryption-*.md`
- **Assignee**: Unassigned

---

## Description

The security review found proliferated hardcoded passphrase strings in demo code and documentation:

1. **Repeated Static Passphrase**:
   - The literal passphrase string `'katlux-client-secret-passphrase-32ch'` is copy-pasted across 9 distinct showcase component pages:
     - `datatable.vue`
     - `gantt.vue`
     - `tree.vue`
     - `treeview.vue`
     - `treepicker.vue`
     - `combobox.vue`
     - `composite-input.vue`
     - `dataiterator.vue`
     - `pagination.vue`
   - In addition, `CKeyManager.vue:61` and `CWebCryptoAESCBCProvider.vue:25` contain inline static credentials.

2. **Hardcoded Tenant Keys**:
   - `apps/showcase/pages/encryption.vue:219` retains a hardcoded tenant master key in source code.

3. **Skill Reference Parity**:
   - Skill documentation files under `.agents/skills/katlux-providers/providers/encryption-*.md` repeat hardcoded passphrase literals instead of documenting secure configuration patterns (e.g. `runtimeConfig`, environment variables, or secure password prompts).

---

## Acceptance Criteria

1. **Centralized Demo Key Configuration**:
   - Extract sample passphrases and key derivation parameters into a centralized demo configuration module (`apps/showcase/config/demoCrypto.ts`) or Nuxt runtime config.
2. **Remove Tenant Key Literals**:
   - Replace hardcoded tenant keys with runtime prompts or generated ephemeral keys.
3. **Skill Documentation Updates**:
   - Update skill files to emphasize that passphrase literals must come from secure runtime stores or environment variables in production.
