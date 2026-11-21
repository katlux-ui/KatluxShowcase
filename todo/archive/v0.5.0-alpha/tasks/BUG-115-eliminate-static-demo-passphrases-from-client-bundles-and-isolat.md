# [BUG-115] Eliminate Static Demo Passphrases from Client Bundles and Isolate Server Demo Keys to Nitro Server Utils

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `apps/showcase/config/demoCrypto.ts`, `apps/showcase/composables/useDemoCrypto.ts`, `apps/showcase/server/api/encryptedDataList.get.ts`, `apps/showcase/pages/components/datatable.vue`
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Re-evaluation of M6 (`apps/showcase/nuxt.config.ts:125-138`, `apps/showcase/config/demoCrypto.ts:14-55`, `apps/showcase/composables/useDemoCrypto.ts`) after `BUG-079` revealed that while `demoCrypto` was removed from `runtimeConfig.public` and `encryption.vue` moved `secretKey` generation into `onMounted`, hardcoded demo passphrases are still bundled into client-side code:

1. **Five Hardcoded Passphrases Still Exported from Client-Imported `apps/showcase/config/demoCrypto.ts` (`demoCrypto.ts:15-20`)**:
   - `apps/showcase/config/demoCrypto.ts` still exports `DEMO_CLIENT_PASSPHRASE`, `DEMO_SERVER_PASSPHRASE`, `DEMO_HMAC_KEY`, `DEMO_LEGACY_CBC_PASSPHRASE`, and `DEMO_MACHINE_KEY`, and `getDemoCryptoConfig()` returns all five.
   - `apps/showcase/composables/useDemoCrypto.ts` imports `getDemoCryptoConfig` from `~/config/demoCrypto` and exposes `getServerDemoKey()` and `getDemoConfig()` to client-side Vue pages.
   - Consequently, all five hardcoded static passphrases are still compiled directly into the client-side browser JavaScript bundle!
2. **Unused Static Constants & Client-Side Server Passphrase Sharing (`datatable.vue:247-262`)**:
   - `DEMO_CLIENT_PASSPHRASE`, `DEMO_LEGACY_CBC_PASSPHRASE`, and `DEMO_MACHINE_KEY` have zero legitimate callers on the client, yet remain exported in `apps/showcase/config/demoCrypto.ts`.
   - `apps/showcase/pages/components/datatable.vue` (`serverSideEncryptedDataProvider`) calls `key: () => getServerDemoKey()`, which reads the static `DEMO_SERVER_PASSPHRASE` (`'katlux-demo-aes-256-secret-passphrase'`) in the browser to decrypt responses from `/api/encryptedDataList`.

---

## 2. Scope & Requirements

- 1. Relocate server-only demo keys (`DEMO_SERVER_PASSPHRASE`, `DEMO_HMAC_KEY`) to `apps/showcase/server/utils/demoCrypto.ts` so they exist exclusively in the Nitro server bundle.
- 2. Delete `DEMO_CLIENT_PASSPHRASE`, `DEMO_LEGACY_CBC_PASSPHRASE`, `DEMO_MACHINE_KEY`, `getDemoCryptoConfig()`, and `getServerDemoKey()` from client-facing `apps/showcase/config/demoCrypto.ts` and `apps/showcase/composables/useDemoCrypto.ts`.
- 3. Update `apps/showcase/pages/components/datatable.vue` and `/api/encryptedDataList` to use an ephemeral per-session key handshake (or session-scoped demo key endpoint) rather than sharing a hardcoded static passphrase in the client bundle.
- 4. Expand `tests/pages/BUG-079-demo-crypto-and-ssr-hydration.test.ts` to assert that `apps/showcase/config/demoCrypto.ts` and `apps/showcase/composables/useDemoCrypto.ts` contain zero static passphrase literals.

---

## 3. Acceptance Criteria

- [x] Move server-only demo passphrases (`DEMO_SERVER_PASSPHRASE`, `DEMO_HMAC_KEY`) into a server-only Nitro utility (`apps/showcase/server/utils/demoCrypto.ts`) or server-only `runtimeConfig` (never `runtimeConfig.public`), and ensure no file under `apps/showcase/pages/**`, `apps/showcase/components/**`, or `apps/showcase/composables/**` imports server crypto constants.
- [x] Remove unused static passphrases (`DEMO_CLIENT_PASSPHRASE`, `DEMO_LEGACY_CBC_PASSPHRASE`, `DEMO_MACHINE_KEY`) and `getDemoCryptoConfig()` from client-imported `apps/showcase/config/demoCrypto.ts` and `apps/showcase/composables/useDemoCrypto.ts` so zero hardcoded symmetric passphrases are shipped in client JavaScript bundles.
- [x] Refactor the `/api/encryptedDataList` server-encrypted showcase demo (`apps/showcase/pages/components/datatable.vue` and `apps/showcase/server/api/encryptedDataList.get.ts`) so the client provider does not import a static hardcoded `DEMO_SERVER_PASSPHRASE` from `config/demoCrypto.ts` (e.g. derive or exchange an ephemeral session demo key per client session or perform server-side decryption before returning rows).
- [x] Audit all showcase pages (`apps/showcase/pages/**`) and example components (`apps/showcase/components/examples/**`) to ensure ephemeral keys are generated strictly on the client after mount (`onMounted`), never synchronously during `<script setup>` SSR execution, and add unit/SSR hydration tests verifying zero static passphrases exist in client bundles or SSR HTML payloads.
