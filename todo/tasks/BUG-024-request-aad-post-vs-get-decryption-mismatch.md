# [BUG-024] Request AAD Context Binding Inconsistent & Breaks POST vs GET Decryption

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `AEncryptionProvider.ts`, `RequestProvider.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts:259, 324-326`, `packages/katlux-providers/services/RequestProvider/RequestProvider.ts:517`, `packages/katlux-providers/services/types/context.ts:150-152`
- **Assignee**: Unassigned

---

## Description

The request AAD binding mechanism introduced in `BUG-015` suffers from semantic and behavioral inconsistencies:

1. **Documentation vs Runtime Mismatch**:
   - `types/context.ts` states: `"When true (default when url or method is provided): binds request context"`.
   - In runtime code (`AEncryptionProvider.ts:259`), `shouldBindReq` evaluates `options.bindRequestContextAad === true`. If omitted, it is falsy (`undefined`), leaving payloads without replay protection by default.

2. **POST vs GET Decryption Failure with Field Encryption**:
   - When `bindRequestContextAad: true` is enabled, the request context binds `req:${method}:${url}`.
   - A resource written or saved via `POST /api/users` binds `|req:POST:/api/users` into the AAD of each field envelope.
   - When that record is subsequently fetched via `GET /api/users` (or `GET /api/users/:id`), the reading request possesses `method: 'GET'`. The generated AAD `|req:GET:...` does not match `|req:POST:...`, triggering an `OperationError` (authentication tag verification mismatch) and rendering the data permanently unreadable over GET.

3. **Raw URL Binding**:
   - The URL is bound without normalizing query parameters, meaning varying parameter order or unrelated query flags break AAD matching.

---

## Acceptance Criteria

1. **Decouple HTTP Method from Persistent Field Envelopes**:
   - Entity and field-level ciphertext AAD must bind persistent entity identity (`record:<id>|field:<name>`), NOT transient transport methods (`POST`/`GET`).
   - Transport AAD (binding URL and method) must be applied strictly to outer request/transport payloads, never to stored record fields.
2. **Deterministic URL Normalization**:
   - If URL context is bound, normalize path and query parameters deterministically (sorted query keys, stripped transient tracking params).
3. **Documentation Parity**:
   - Align `types/context.ts` and skill documentation to accurately describe the default value of `bindRequestContextAad`.
