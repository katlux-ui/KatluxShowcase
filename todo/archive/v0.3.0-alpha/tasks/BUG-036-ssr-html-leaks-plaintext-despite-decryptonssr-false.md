# [BUG-036] SSR HTML Leaks Plaintext Despite `decryptOnSSR: false` via Provider `refreshData`

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (Critical / Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CAPIFlatClientDataProvider.ts`, `encryptionHelpers.ts`
- **Related Files**: `packages/katlux-providers/services/DataProvider/CAPIFlatClientDataProvider.ts:436-442`, `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts:229-234`, `packages/katlux-providers/services/DataProvider/encryptionHelpers.ts:112-124`, `packages/katlux-providers/services/DataProvider/CFlatServerDataProvider.ts:140-143`
- **Assignee**: Unassigned

---

## Description

The Katlux zero-trust encryption default requires that when `decryptOnSSR: false` is configured, data is **never** decrypted in the server environment (Node/Nitro), ensuring that no decrypted plaintext is ever serialized into the generated server-rendered HTML document.

While `RequestProvider` correctly refuses to decrypt in SSR mode when `decryptOnSSR: false`, a bypass occurs at the DataProvider layer:
1. `CAPIFlatClientDataProvider.refreshData()` places the raw encrypted response into `this.allData`.
2. It then invokes `loadPageData()`, which calls `decryptPageRows()`.
3. `decryptPageRows()` in `encryptionHelpers.ts:112-124` **does not check if it is running on the server** or whether `decryptOnSSR: false`.
4. It calls `cipher.decryptFields()` and decrypts the rows into `pageData`.
5. When Vue SSR renders the component template (`KDatatable`), it reads `pageData` and renders decrypted plaintext into the HTML sent over the wire!
6. The existing test `"preserves ciphertext in SSR hydration payload when decryptOnSSR is false"` only inspected `RequestProvider`, missing the DataProvider rendering bypass entirely.

---

## Acceptance Criteria

1. **Server Environment Guard in `decryptPageRows`**:
   - In `encryptionHelpers.ts` and `decryptPageRows()`, check whether execution is occurring in an SSR/server environment (`typeof window === 'undefined'`).
   - If `typeof window === 'undefined'` and `encryption.decryptOnSSR !== true`, DO NOT decrypt `pageRows`. Leave them as ciphertext envelopes.
2. **HTML Wire Leak Test**:
   - Create an end-to-end SSR test asserting that the generated HTML string (`renderToString`) contains zero decrypted plaintext values when `decryptOnSSR: false`.
