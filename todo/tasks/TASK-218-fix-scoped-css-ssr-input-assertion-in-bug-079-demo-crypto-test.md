# [TASK-218] Fix scoped-CSS SSR input assertion in BUG-079 demo crypto test

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `apps/showcase` (`tests/pages/BUG-079-demo-crypto-and-ssr-hydration.test.ts`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-27T00:53:44.034Z
- **Updated**: 2026-11-27
- **Closed At**: 2026-11-27T00:58:56.973Z

---

## 1. Objective

After extracting the Interactive Demo tab of `encryption.vue` into `EncryptionInteractiveTab.vue` with `<style scoped>`, Vue SSR renders `<input data-label="Secret Key / Passphrase" value data-v-07c95838>`. The brittle substring assertion in `tests/pages/BUG-079-demo-crypto-and-ssr-hydration.test.ts:155` checks for `<input data-label="Secret Key / Passphrase" value>` without allowing scoped-CSS `data-v-*` attributes, causing a false failure.

---

## 2. Scope & Requirements

- Update the SSR empty-value assertion in `tests/pages/BUG-079-demo-crypto-and-ssr-hydration.test.ts:155` to match the empty `value` attribute with optional Vue scoped `data-v-*` attributes while still ensuring no non-empty key value is rendered during SSR.
- Verify `tests/pages/BUG-079-demo-crypto-and-ssr-hydration.test.ts` passes.

---

## 3. Acceptance Criteria

- [x] `tests/pages/BUG-079-demo-crypto-and-ssr-hydration.test.ts` verifies the empty SSR `secretKey` input while accounting for Vue scoped-style `data-v-*` attributes.
- [x] `npm run ai:test -- tests/pages/BUG-079-demo-crypto-and-ssr-hydration.test.ts` passes cleanly.
