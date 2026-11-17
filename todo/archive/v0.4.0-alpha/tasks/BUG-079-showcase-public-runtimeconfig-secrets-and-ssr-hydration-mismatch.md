# BUG-079: Showcase Demo Secrets: Public RuntimeConfig HTML Payload Exposure, SSR Ephemeral Key Hydration Mismatch, and Static Passphrase Anti-Patterns

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Security & Hydration Defect) |
| **Package** | `apps/showcase` |
| **Subsystem** | Showcase Config & Provider Demo Pages |
| **Affected Files** | `apps/showcase/nuxt.config.ts`, `apps/showcase/pages/providers/request/encryption.vue`, `apps/showcase/config/demoCrypto.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External audit of the Katlux Showcase (`apps/showcase`) revealed three security, architectural, and SSR hydration defects:

1. **Demo Passphrases Exposed in Public `runtimeConfig` HTML Payload (`apps/showcase/nuxt.config.ts:125-138`)**:
   - In `apps/showcase/nuxt.config.ts`:
     ```typescript
     runtimeConfig: {
       public: {
         demoCrypto: {
           clientPassphrase: 'DEMO_CLIENT_PASSPHRASE',
           backupPassphrase: 'DEMO_BACKUP_PASSPHRASE',
           hrPassphrase: 'DEMO_HR_PASSPHRASE',
           financePassphrase: 'DEMO_FINANCE_PASSPHRASE',
           opsPassphrase: 'DEMO_OPS_PASSPHRASE',
         },
       },
     },
     ```
   - In Nuxt 3, all values placed in `runtimeConfig.public` are serialized directly into the initial SSR HTML payload (`<script id="__NUXT_DATA__">`) on **every single page request**, across the entire showcase application!
   - Even when a user visits pages that do not use encryption, all five passphrases are publicly embedded in the DOM and visible via "View Page Source" or automated scrapers.

2. **SSR Ephemeral Key Hydration Mismatch (`apps/showcase/pages/providers/request/encryption.vue:571`)**:
   - In `apps/showcase/pages/providers/request/encryption.vue`:
     ```typescript
     const secretKey = ref(generateEphemeralTenantKey())
     ```
   - `generateEphemeralTenantKey()` generates a random cryptographic key at runtime (`crypto.getRandomValues`).
   - Because this is invoked synchronously in `<script setup>` during Nuxt SSR, the server renders HTML with random key $K_1$, while the client executes `<script setup>` during hydration and generates random key $K_2$ ($K_1 \neq K_2$).
   - This causes Vue SSR hydration mismatch errors, text flicker, mismatched encryption states between server-rendered HTML and client reactive state, and potential decryption failures during initial page hydration.

3. **Orphaned `getDemoCryptoConfig()` & Insecure Sample Code Patterns (`apps/showcase/config/demoCrypto.ts:14-55`)**:
   - In `apps/showcase/config/demoCrypto.ts`, the helper `getDemoCryptoConfig()` was implemented to provide structured access to cryptographic configuration, but audit confirms **0 callers** across the entire repository.
   - Instead, nine showcase demo pages import static plaintext strings directly (e.g. `DEMO_CLIENT_PASSPHRASE`).
   - This promotes insecure key management anti-patterns to developers consuming the Katlux showcase as reference architecture.

---

## 2. Root Cause Analysis

1. **Nuxt Public RuntimeConfig Serialization**:
   - Nuxt's hydration mechanism requires `runtimeConfig.public` to match between server and client, so the entire `public` dictionary is serialized into `__NUXT_DATA__`. Sensitive credentials or mock passphrases placed in `public` cannot be excluded on a per-page basis.
2. **Server/Client Non-Determinism in Setup**:
   - Any state initialized in `<script setup>` without `useState()` or an `onMounted()` guard that invokes non-deterministic functions (`Date.now()`, `Math.random()`, `crypto.getRandomValues()`) will produce differing values between the Node.js server render and browser hydration.
3. **Hardcoded Demo Key Fragmentation**:
   - Showcase pages bypass the centralized config in `demoCrypto.ts` and directly bind raw string constants to provider instances, demonstrating unsafe patterns where passphrases are embedded in component code.

---

## 3. Required Remediation

1. **Remove Passphrases from Public RuntimeConfig**:
   - Remove `demoCrypto` passphrases from `runtimeConfig.public` in `apps/showcase/nuxt.config.ts`.
   - If mock keys are needed for browser demos, manage them strictly client-side via a secure in-memory composable or lazy demo store initialized on the client.
2. **Fix SSR Hydration Mismatch in `encryption.vue`**:
   - Wrap `generateEphemeralTenantKey()` in an `onMounted()` hook or initialize `secretKey` with a deterministic placeholder/empty state during SSR, generating the ephemeral key only on client mount.
   - Alternatively, use Nuxt's `useState('ephemeral-tenant-key', () => generateEphemeralTenantKey())` so the server-generated key is safely transferred to client hydration payload without re-generating a mismatched client key.
3. **Adopt Centralized `demoCrypto.ts` or Client-Only Demo Composable**:
   - Refactor the 9 showcase demo pages to consume `getDemoCryptoConfig()` or an explicit client-only demo helper `useDemoCrypto()`.
   - Add clear warning callouts in the showcase UI reminding developers that in-memory demo keys must never be used in production applications.

---

## 4. Acceptance Criteria

- [x] `runtimeConfig.public.demoCrypto` is completely removed from `apps/showcase/nuxt.config.ts`.
- [x] Inspecting page source (`__NUXT_DATA__`) on showcase pages confirms zero passphrase leakage.
- [x] Navigating to `/providers/request/encryption` produces zero Vue SSR hydration mismatch warnings in the browser console.
- [x] Ephemeral tenant key is consistent between SSR render and client mount, or safely generated client-side inside `onMounted`.
- [x] `getDemoCryptoConfig()` is utilized by demo pages or replaced with a documented `useDemoCrypto()` composable.
- [x] All showcase pages build cleanly (`npm run build` in `apps/showcase`).

