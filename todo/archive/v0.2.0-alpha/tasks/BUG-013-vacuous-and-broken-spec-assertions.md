# [BUG-013] Vacuous & Type-Broken Spec Assertions in `@katlux/providers`

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / Test Suite
- **Assignee**: Antigravity
- **Depends on**: `[BUG-012]`

---

## Description
The strict package-level typecheck (`npx tsc -p packages/katlux-providers/tsconfig.json --noEmit`) finds errors **inside spec files**. At least one of them makes a security assertion pass without checking anything. The root `npm run typecheck` misses these because the root tsconfig is not `strict`.

### 1. Server-side "cache stays encrypted" assertion can never run
- File: [RequestProvider.encryption.spec.ts:138-141](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestProvider.encryption.spec.ts#L138-L141)
```ts
// Cached data on server must ALSO remain encrypted envelope
const cachedRaw = await cache.get<any>(cache.getKeyList()[0] || '')
if (cachedRaw) {
    expect(cachedRaw.__encrypted).toBe(true)
}
```
- `ACacheProvider.getKeyList()` returns `Array<string> | Promise<Array<string>>`. Indexing a Promise with `[0]` gives `undefined`, so the lookup always uses key `''`.
- `cache.get('')` returns `null`, so the `if (cachedRaw)` guard skips the assertion. **The test passes whether the cache holds ciphertext, plaintext or nothing.**
- TS error: `TS7053: Element implicitly has an 'any' type because expression of type '0' can't be used to index type 'Promise<string[]>'`.

### 2. `opts` possibly undefined in abort-signal tests
- File: [batchUpdates.spec.ts:163, 175](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/DataProvider/batchUpdates.spec.ts#L155-L180)
- `setPageDataHandler(async (_p, _s, _f, _st, opts) => { opts.signal?.addEventListener(...) })`. The handler's `opts` parameter is optional in the type signature (`TS18048`).
- If the provider ever calls the handler without `opts`, the test throws a `TypeError` inside a never-resolving promise instead of failing clearly on `expect(abortReceived).toBe(true)`.

### 3. Systemic risk: conditional assertions
The pattern `if (x) { expect(...) }` lets tests pass silently whenever the precondition breaks. Item 1 is one confirmed case; there may be others across the 170+ spec files.

---

## Proposed Fix
- [x] **RequestProvider.encryption.spec.ts**:
  - `const keys = await cache.getKeyList()`
  - `expect(keys.length).toBeGreaterThan(0)` (the cache **must** have been written)
  - `const cachedRaw = await cache.get<any>(keys[0])`
  - `expect(cachedRaw).not.toBeNull()`
  - `expect(cachedRaw.__encrypted).toBe(true)`
  - also assert that the plaintext of a known field does not appear anywhere in `JSON.stringify(cachedRaw)`
  - Removed the `if` guard.
- [x] **batchUpdates.spec.ts**: `opts?.signal?.addEventListener(...)` ensures safe handling with no unhandled promise rejections.
- [x] Strict package typecheck `npx tsc -p packages/katlux-providers/tsconfig.json --noEmit` exits with 0 errors.

---

## Acceptance Criteria
- [x] `npx tsc -p packages/katlux-providers/tsconfig.json --noEmit` reports **0 errors**.
- [x] `RequestProvider.encryption.spec.ts` verifies that the server cache stores encrypted data and no plaintext leaks.
- [x] Both `RequestProvider.encryption.spec.ts` and `batchUpdates.spec.ts` pass cleanly.

---

## Resolution
1. **RequestProvider.encryption.spec.ts**:
   - Resolved `await cache.getKeyList()` before indexing.
   - Removed `if (cachedRaw)` conditional assertion.
   - Added assertions verifying key presence (`expect(keys.length).toBeGreaterThan(0)`), non-null cache item (`expect(cachedRaw).not.toBeNull()`), encryption flag (`expect(cachedRaw.__encrypted).toBe(true)`), and ciphertext leakage absence (`expect(JSON.stringify(cachedRaw)).not.toContain('CONFIDENTIAL-007')`).
2. **batchUpdates.spec.ts**:
   - Safely guarded optional `opts?.signal` access against undefined in the mock page data handler.
3. **Strict Verification**:
   - `npx tsc -p packages/katlux-providers/tsconfig.json --noEmit` exits 0 with 0 errors.
   - Tests execute and pass in `npx vitest run`.

---

## Verification Commands
```bash
npx tsc -p packages/katlux-providers/tsconfig.json --noEmit
npx vitest run packages/katlux-providers/services/RequestProvider/RequestProvider.encryption.spec.ts
npx vitest run packages/katlux-providers/services/DataProvider/batchUpdates.spec.ts
npm test
```

