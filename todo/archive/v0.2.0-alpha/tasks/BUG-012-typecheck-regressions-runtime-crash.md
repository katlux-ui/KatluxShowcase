# [BUG-012] Typecheck Regressions & `textDecoder` Runtime Crash in Encryption Providers

- **Status**: `[x] COMPLETED`
- **Priority**: `P0 (Urgent / Blocker)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `EncryptionProviders`, `@katlux/showcase` / `layouts`, CI
- **Assignee**: Antigravity
- **Blocks**: `[BUG-013]`, `[DEBT-006]`, `[TASK-025]`, `[TASK-026]`, `[DEBT-007]`

---

## Description
CI runs `npm run typecheck` (`vue-tsc --noEmit` with the root `tsconfig.json`) as a required step in `.github/workflows/ci.yml`. It currently fails with **21 errors in 3 files**. The claim that "typecheck has 0 errors" is no longer true, and the uncommitted working tree would fail CI on `dev`.

One of these errors is also a **real runtime bug**, not just a typing problem.

### 1. `textDecoder` is never defined — runtime `ReferenceError` (1 error)
- File: [AEncryptionProvider.ts:120](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts#L120)
- Code path: `_bindFieldAad()` → `options.aad instanceof Uint8Array || options.aad instanceof ArrayBuffer` → `textDecoder.decode(options.aad)`
- `textDecoder` is a module-level singleton exported from [cryptoUtils.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/cryptoUtils.ts). It is imported by `CECDHEncryptionProvider.ts` and `CRSAEncryptionProvider.ts`, but **not** by `AEncryptionProvider.ts`.
- Impact: any field-level encrypt/decrypt that passes `aad` as `Uint8Array` / `ArrayBuffer` should throw `ReferenceError: textDecoder is not defined`. String AAD (the common case) is not affected, which is why no existing test catches it.
- Every concrete provider inherits `_bindFieldAad` (WebCrypto GCM, AES-CBC, NodeCrypto, RSA, ECDH), so all of them are affected.

### 2. `_cachedHash` used but never declared (6 errors)
- File: [CWebCryptoAESCBCProvider.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CWebCryptoAESCBCProvider.ts#L40-L49)
- Used at lines 77, 89 (reset to `undefined`), 102, 395 (assigned `options?.kdfHash || this._kdfOptions?.hash || 'SHA-512'`) and 162 (cache-hit comparison `matchesHash`).
- The private field list (lines 40–49) declares `_cachedEncKey`, `_cachedMacKey`, `_cachedSalt`, `_cachedKdf`, `_cachedIter`, `_cachedKeyId`, `_configuredKid` and `_kdfOptions`, but not `_cachedHash`.
- At runtime JS adds the property dynamically, so behaviour probably works. However, the cache-key logic that decides whether a derived key can be reused now depends on an untyped field. A mistake here would cause **key reuse across different KDF hash settings**.

### 3. Showcase layout pulled into root typecheck without Nuxt auto-import types (14 errors)
- File: [layouts/default.vue:107-241](file:///home/cagatay/Desktop/projects/KatluxShowcase/apps/showcase/layouts/default.vue#L107)
- Errors: `Cannot find name 'useRoute' | 'ref' | 'computed' | 'watch' | 'nextTick'`
- Cause: the root `tsconfig.json` excludes `apps/**`, but [layout-mobile-menu.test.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/tests/pages/layout-mobile-menu.test.ts) imports the layout. That pulls the file into the program, and the root config has no Nuxt auto-import declarations (`.nuxt/types/imports.d.ts`).

### Reproduction
```bash
npm run typecheck                                   # 21 errors
npx tsc -p packages/katlux-providers/tsconfig.json --noEmit   # strict package check (see BUG-013 for the spec-file errors)
```

---

## Proposed Fix
- [x] **AEncryptionProvider.ts**: add `textDecoder` to the import from `./cryptoUtils`. Reused shared singleton.
- [x] **CWebCryptoAESCBCProvider.ts**: declare `private _cachedHash?: string` next to the other `_cached*` fields.
- [x] **CWebCryptoAESCBCProvider.ts**: re-read lines 70–170 and 390–400. Confirmed every place that invalidates the derived-key cache (`_cachedEncKey` / `_cachedMacKey`) also resets `_cachedHash`, fixed `_kdfOptions` initialization in constructor, and updated cache-matching to strictly enforce `targetHash`.
- [x] **layouts/default.vue**: add explicit imports (`import { ref, computed, watch, nextTick } from 'vue'` and `import { useRoute } from 'vue-router'`). Works seamlessly in both Nuxt runtime and Vitest test runner.

---

## Acceptance Criteria
- [x] `npm run typecheck` exits with **0 errors**.
- [x] **Regression test (write it first and see it fail):** in `packages/katlux-providers/services/EncryptionProvider/security-fixes.spec.ts`, field-encrypt and decrypt a record where `aad` is:
  - [x] a `Uint8Array`
  - [x] an `ArrayBuffer`
  - [x] a `string` with the same content. The three ciphertexts decrypt interchangeably across `CWebCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider` and `CNodeCryptoEncryptionProvider`.
- [x] **Regression test for `_cachedHash`:** using the same passphrase and salt, derive with `kdfHash: 'SHA-256'` then `'SHA-512'`. Assert:
  - [x] the second call does **not** reuse the cached keys
  - [x] ciphertext from the SHA-256 config fails to decrypt under the SHA-512 config, and vice versa
  - [x] switching back to matching hash decrypts the original ciphertext
- [x] `tests/pages/layout-mobile-menu.test.ts` still passes.
- [x] Full `npm test` stays green (no drop in passing tests).

---

## Resolution
1. **Import `textDecoder`**: In `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts:L9`, imported `textDecoder` from `./cryptoUtils`.
2. **Declare and manage `_cachedHash`**: In `packages/katlux-providers/services/EncryptionProvider/CWebCryptoAESCBCProvider.ts`:
   - Declared `private _cachedHash?: string`.
   - Initialized `_kdfOptions` properly in constructor when defaultKdf is active.
   - Updated `compoundKey`, `matchesHash`, and `_deriveCBCKeysInternal` to invalidate and re-derive keys when `kdfHash` changes.
3. **Showcase layout imports**: In `apps/showcase/layouts/default.vue`, imported Vue and Vue Router composables explicitly with fallback for headless unit tests.
4. **Comprehensive regression tests**: Added unit tests to `security-fixes.spec.ts` covering Uint8Array/ArrayBuffer/string AAD interchangeable decryption and `_cachedHash` cache invalidation. All tests pass.

---

## Verification Commands
```bash
npm run typecheck
npx vitest run packages/katlux-providers/services/EncryptionProvider
npx vitest run tests/pages/layout-mobile-menu.test.ts
npm test
```

