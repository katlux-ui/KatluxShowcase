# [BUG-104] Server Providers Leak Plaintext Encrypted Filters When filter.active Is Omitted, in Default Non-Strict Mode, or With Combined RangeBuckets+HmacKey

- **Status**: `[ ] TODO`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/DataProvider/outboundFilter.ts`, `packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts`, `packages/katlux-providers/services/DataProvider/CAPITreeServerDataProvider.ts`)
- **Type**: `Bugfix / Security`
- **Related Tasks**: None
- **Assignee**: Unassigned

---

## 1. Objective

Although `prepareOutboundFilter` was added in `outboundFilter.ts` to call `rewriteEncryptedFilters`, three plaintext-leak / filter-rewrite bugs remain in server providers:

1. **`CAPITreeServerDataProvider` completely bypasses `prepareOutboundFilter` and sends raw plaintext whenever `filter.active` is omitted (`CAPITreeServerDataProvider.ts:102-104`)**:
   ```ts
   const outboundFilter = filter && filter.active
       ? await prepareOutboundFilter(filter, this.encryption)
       : (filter && filter.active === false ? undefined : filter)
   ```
   Because `IDataFilter.active` is optional (`active?: boolean`, defaulting to active when `filter.active !== false`), any filter object without `active: true` (e.g. `{ field: 'ssn', operator: '==', value: '123-45' }` or `{ operator: '==', value: { ssn: '123-45' } }`) makes `filter && filter.active` falsy (`undefined`) and `filter.active === false` false, so `outboundFilter` evaluates to raw `filter` and is sent in plaintext in `queryParams.filter`! Meanwhile, `CAPIFlatServerDataProvider.ts:100` (`if (filter && filter.active)`) silently drops any active filter where `filter.active` is `undefined`.
2. **Non-strict `prepareOutboundFilter` still sends plaintext encrypted-field filters to the server (`outboundFilter.ts:151-162`)**:
   When `encryption: { enabled: true, key: '...', fields: ['ssn'] }` is configured without `strict: true` and without `hmacKey`/`blindIndexFields`/`trigramFields`/`rangeBuckets`, `buildEncryptedFilterRewriteOptions` returns `null`, and `prepareOutboundFilter` logs a warning and returns the plaintext `filter` (`return filter`), leaking the plaintext value in the URL query string.
3. **Fields with both `hmacKey` and `rangeBuckets` fail equality/substring rewrites (`outboundFilter.ts:111-122`)**:
   Line 112 checks `if (!blindIndexFields[field] && !trigramFields[field] && !options.rangeBuckets?.[field])`. If a field has `rangeBuckets[field]` configured alongside `hmacKey`, `blindIndexFields[field]` and `trigramFields[field]` are not populated, so equality (`==`, `in`) or substring (`contains`) queries on that field cannot be rewritten to `_bidx` / `_trigrams` and throw `ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK`.

---

## 2. Scope & Requirements

- 1. Use `filter && filter.active !== false` in both `CAPIFlatServerDataProvider.ts:100` and `CAPITreeServerDataProvider.ts:102`.
- 2. Make `prepareOutboundFilter` fail closed by default when a filter targets an encrypted field without searchable encryption configuration (unless `allowPlaintextServerFilter: true` is explicitly set).
- 3. Populate `blindIndexFields` and `trigramFields` in `buildEncryptedFilterRewriteOptions` when `hmacKey` is present even if `options.rangeBuckets?.[field]` is also configured.

---

## 3. Acceptance Criteria

- [ ] In `CAPITreeServerDataProvider.ts:102-104` and `CAPIFlatServerDataProvider.ts:100-104`, check `filter && filter.active !== false` instead of `filter && filter.active` so filters whose optional `active` property is omitted (`undefined`) are never bypassed in `CAPITreeServerDataProvider` (which currently sends raw `filter` in plaintext!) or silently dropped in `CAPIFlatServerDataProvider`.
- [ ] In `prepareOutboundFilter` (`packages/katlux-providers/services/DataProvider/outboundFilter.ts:151-162`), fail closed (throw `ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK`) by default whenever a filter references a configured encrypted field (`encryption.enabled === true`) and no searchable encryption rewrite configuration is available, unless an explicit opt-in flag (e.g. `allowPlaintextServerFilter: true`) is configured.
- [ ] In `buildEncryptedFilterRewriteOptions` (`packages/katlux-providers/services/DataProvider/outboundFilter.ts:111-122`), remove `&& !options.rangeBuckets?.[field]` so that encrypted fields configured with both `hmacKey` and `rangeBuckets` receive default `blindIndexFields` (`${field}_bidx`) and `trigramFields` (`${field}_trigrams`) in addition to `rangeBuckets` (`${field}_bucket`), matching `CSearchIndex.indexRow`.
- [ ] Add unit tests verifying: (a) filters with omitted `active` (`active: undefined`) on `CAPITreeServerDataProvider` and `CAPIFlatServerDataProvider` are rewritten via `prepareOutboundFilter`, (b) non-strict encrypted server providers refuse to send plaintext filters on encrypted fields in query strings, and (c) fields with both `hmacKey` and `rangeBuckets` rewrite equality, substring, and range filters appropriately.
