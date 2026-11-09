# [BUG-052] `RequestProvider` & `AEncryptionProvider`: Request Context AAD Query Mismatch on Cache Write and Strict Decrypt Binding

- **Status**: `[x] CLOSED`
- **Priority**: `P1`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`RequestProvider`, `AEncryptionProvider`)
- **Related Files**:
  - `packages/katlux-providers/services/RequestProvider/RequestProvider.ts`
  - `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts`
  - `packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.ts`
  - `packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts`

---

## 1. Problem Statement & Root Cause

Following the initial fixes for `BUG-015` (normalizing URLs with query parameters and decoupling field-level AAD from HTTP request context AAD), two inconsistencies remain in how `bindRequestContextAad` is applied across `RequestProvider` and `AEncryptionProvider`:

### Issue A: `RequestProvider` Passes Raw `url` (Without `query`) When Encrypting Cache Entries and Inner Step-3 Payloads
In `RequestProvider.ts`:
- Outbound mutation encryption (`L505`), inbound outer response decryption (`L975`), and `decryptPayloadIfNeeded` step 1 (`L869`) compute `const effectiveUrl = this.resolveFullRequestUrl(url, query)` and pass `effectiveUrl` into `this.buildEncryptionContext(...)`.
- **However**, when encrypting the response payload for cache storage (`RequestProvider.ts:1007`):
  ```ts
  const cacheContext = this.buildEncryptionContext(encOptions, url, options?.method || 'GET', isServer)
  ```
  and in `decryptPayloadIfNeeded` step 3 (`RequestProvider.ts:885`):
  ```ts
  const context = this.buildEncryptionContext(encOptions, url, options?.method || 'GET', isServer)
  ```
  `RequestProvider` passes the raw `url` **without `query`** instead of `effectiveUrl`!
- **Impact**: When `bindRequestContextAad: true` is enabled on a GET request with `options.query` (e.g., `url = '/api/users'`, `query = { page: 1 }`), the cache write at `L1007` binds AAD `req:GET:/api/users`, whereas on the subsequent cache hit, `decryptPayloadIfNeeded` step 1 (`L869`) attempts to decrypt the cached envelope using `effectiveUrl` (`req:GET:/api/users?page=1`). In `strict: true` mode (where legacy URL fallback without query is disabled), every cache hit with query parameters fails AES-GCM authentication!

### Issue B: `AEncryptionProvider._resolveEffectiveAad` Binds Request Context on Decrypt Even When `bindRequestContextAad` Is Not Enabled
In `AEncryptionProvider.ts:374-378`:
```ts
const hasReqContext = Boolean(options.url || options.method)
const shouldBindReq = isDecrypt ? hasReqContext : (options.bindRequestContextAad === true && hasReqContext)
```
- On encryption (`isDecrypt = false`), `req:${method}:${normalizedUrl}` is only bound into AAD when `options.bindRequestContextAad === true`.
- On decryption (`isDecrypt = true`), `shouldBindReq` evaluates to `true` whenever `options.url` or `options.method` is present—even when `options.bindRequestContextAad` is `undefined` or `false`!
- Because `RequestProvider.buildEncryptionContext` (`L510-L536`) always populates `url` and `method`, decrypting an outer transport envelope that was encrypted with the default `bindRequestContextAad: false` (so `payload.aad` is `undefined`) under `strict: true` mode causes `CWebCryptoEncryptionProvider.ts:504` (`const shouldApplyAad = Boolean(aad && (payload.aad === true || options?.strict || payload.aad === undefined))`) to pass `aad = 'req:GET:...'` to AES-GCM `subtle.decrypt` with no fallback allowed (`!options?.strict` at `L522`), resulting in an immediate authentication failure (`OperationError`).

---

## 2. Proposed Solution

1. **Use `effectiveUrl` Consistently in `RequestProvider.ts`**:
   - In `RequestProvider.decryptPayloadIfNeeded` (`L885`), pass `effectiveUrl` instead of `url` to `this.buildEncryptionContext(...)`.
   - In `RequestProvider.executeFetch` cache write (`L1007`), pass `effectiveUrl` (`this.resolveFullRequestUrl(url, query)`) instead of `url` to `this.buildEncryptionContext(...)`.
2. **Align Request Context AAD Resolution on Decrypt in `AEncryptionProvider.ts`**:
   - In `AEncryptionProvider._resolveEffectiveAad` (`L375`), only bind `req:${method}:${normalizedUrl}` when `options.bindRequestContextAad === true` (matching the encryption path), rather than unconditionally whenever `isDecrypt && hasReqContext` is true.

---

## 3. Acceptance Criteria

- [x] `RequestProvider` passes `effectiveUrl` (including `options.query`) to `buildEncryptionContext` at both `L885` and `L1007`.
- [x] A cached GET request with `options.query` and `encryption: { enabled: true, bindRequestContextAad: true, strict: true }` succeeds on both initial fetch and subsequent cache hits without relying on non-strict fallback retries.
- [x] A GET request with `encryption: { enabled: true, strict: true }` (and default `bindRequestContextAad: undefined` / `false`) successfully decrypts outer transport envelopes that were encrypted without request context AAD.
- [x] Unit tests in `RequestProvider.cache-encryption.spec.ts` cover `bindRequestContextAad: true` with `query` parameters in `strict: true` mode and default `bindRequestContextAad: false` in `strict: true` mode.

