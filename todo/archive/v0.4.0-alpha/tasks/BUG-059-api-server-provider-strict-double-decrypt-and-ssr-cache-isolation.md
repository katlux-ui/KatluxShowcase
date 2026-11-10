# [BUG-059] `CAPIFlatServerDataProvider` Double Decryption in `strict: true` Mode, SSR Cache Key Isolation, and `useChartData` Server Provider Support

- **Status**: `[x] CLOSED`
- **Priority**: `P1`
- **Package**: `@katlux/providers`, `@katlux/block-charts`
- **Created**: `2026-11-08`

## 1. Summary & Context

Following commits `d5eed9e` (which fixed double decryption in `CAPIFlatClientDataProvider` and `CAPITreeClientDataProvider`) and `271e5d7` (which isolated uncontextualized SSR in-flight deduplication), three data-layer issues remain open:

1. **`CAPIFlatServerDataProvider` + `CFlatServerDataProvider` double/triple decryption breaks `strict: true` mode**:
   - In [`CAPIFlatServerDataProvider.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts#L22-L35) and [`CAPIFlatServerDataProvider.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts#L105-L120), `this.requestProvider.setEncryption(options.encryption)` configures `RequestProvider` to decrypt responses during `requestProvider.get(this.apiUrl, ...)` because `skipDecryption: true` is NOT passed in `getOptions` (`L112`).
   - Then `CAPIFlatServerDataProvider.onDataReceived` (`L33`) calls `await decryptPageRows(rows, this.encryption, { isClient: this.isClient })` on the already-decrypted rows, AND `CFlatServerDataProvider.loadPageData()` ([`CFlatServerDataProvider.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/DataProvider/CFlatServerDataProvider.ts#L150-L153)) calls `decryptPageRows` a third time!
   - Because `decryptPageRows` ([`encryptionHelpers.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/DataProvider/encryptionHelpers.ts#L120)) checks `if (!hasEncryptedRows && !encryption?.strict) return { rows, decrypted: false }`, when `strict: true` is enabled, `decryptPageRows` does not short-circuit on already-decrypted rows and calls `cipherProvider.decrypt` on plaintext fields, failing every row with a strict decryption violation!
2. **Uncontextualized SSR requests (`event === null`) share cache keys without tenant identity in `RequestProvider`**:
   - In [`RequestProvider.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestProvider.ts#L345-L355), when `isServer && !event`, `getInFlightMap` returns an isolated per-call `new Map()` so concurrent requests without an H3 `event` never deduplicate across tenants.
   - However, in [`RequestProvider.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestProvider.ts#L950-L1010), `this.cacheProvider.get(uniqueKey, ...)` and `this.cacheProvider.set(uniqueKey, ...)` are still called even when `isServer && !event`. While `CServerSessionCache` safely refuses writes when `sessionId === '__no_session__'`, if `this.cacheProvider` is `CMemoryCache` (or a custom cache provider) on SSR and `event` is missing, `getUniqueKey` (`L394-428`) produces a cache key with no `authTenantIdentity` suffix, risking cross-tenant cache hits on the server.
3. **`useChartData` with server providers only renders a single page (`pageData`)**:
   - In [`useChartData.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-block-charts/src/runtime/composables/useChartData.ts#L32-L77), `extractProviderItems` checks `_rowMap`, `filteredData`, `allData`, and falls back to `pageData`. Because server providers (`CFlatServerDataProvider`, `CAPIFlatServerDataProvider`) only populate `pageData` unless accumulation or unpaged fetching is used, charts bound to a paginated server provider only display the current page (`pageSize: 10`).

## 2. Affected Files

- `packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts`
- `packages/katlux-providers/services/DataProvider/CAPITreeServerDataProvider.ts`
- `packages/katlux-providers/services/DataProvider/CFlatServerDataProvider.ts`
- `packages/katlux-providers/services/RequestProvider/RequestProvider.ts`
- `packages/katlux-block-charts/src/runtime/composables/useChartData.ts`

## 3. Acceptance Criteria

- [x] Pass `skipDecryption: true` in `CAPIFlatServerDataProvider` (and `CAPITreeServerDataProvider` if applicable) when provider-level encryption (`lazy` or `fields` or provider `decryptPageRows`) handles decryption, and eliminate redundant `decryptPageRows` calls between `CAPIFlatServerDataProvider.onDataReceived` and `CFlatServerDataProvider.loadPageData()` so `strict: true` succeeds on every page load.
- [x] In `RequestProvider.get()`, when running on the server (`isServer`) without a resolved request context (`!event`) and without an explicit per-tenant encryption key ID, bypass shared server-side cache reads/writes (just as `getInFlightMap` isolates deduplication when `isServer && !event`) and log a developer warning if `Cookie` headers cannot be forwarded.
- [x] In `useChartData`, document or support full-dataset loading for server providers (e.g., via an opt-in `fetchAll` / unpaged fetch or accumulated `_allData` extraction when available).
- [x] Add unit tests verifying `CAPIFlatServerDataProvider` with `encryption: { enabled: true, strict: true, fields: ['secret'] }` and SSR `RequestProvider` with `CMemoryCache` when `event` context is absent.

