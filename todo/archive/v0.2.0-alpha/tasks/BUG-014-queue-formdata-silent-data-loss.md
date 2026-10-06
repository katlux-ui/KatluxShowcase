# [BUG-014] Silent Data Loss When Enqueuing FormData / Blob Bodies

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `RequestQueue`
- **Assignee**: Antigravity
- **Discovered in**: `[TASK-025-1]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/completed-tasks/TASK-025-1-request-queue-encryption.md)

---

## Description
When an offline mutation request with a `FormData`, `Blob`, or binary payload is enqueued into `RequestQueue`, `sanitizeOptions` processes the options before persisting them to storage via `JSON.stringify()`.

Because `JSON.stringify(new FormData())` serializes to `"{}"`, the queued body is wiped, resulting in silent payload loss when the queue is subsequently flushed to the network.

## Evidence & Verification
Covered in `RequestQueue.encryption.spec.ts` and `RequestQueue.multipart.spec.ts`:
- Test: `"serializes and preserves FormData bodies without silent data loss when enqueuing (BUG-014 resolved)"`
- Verifies that `queuedBody` preserves structured entries and flushes a live `FormData` instance to `$fetch`.

---

## Resolution Details
1. **Custom Binary & Multipart Serialization Adapter**:
   - Implemented `RequestQueue.serializeBody` and `RequestQueue.reconstituteBody` in [`RequestQueue.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestQueue.ts).
   - Supports:
     - `FormData`: converts entries into structured array `[key, string | ISerializedBlob | ISerializedFile]`.
     - `Blob` / `File`: extracts buffer via `.arrayBuffer()` or `FileReader` fallback, converts to Base64 with MIME type, name, and timestamp.
     - `ArrayBuffer` & `ArrayBufferView` (`Uint8Array`, etc.): encodes binary bytes to Base64.
     - `URLSearchParams`: encodes query string safely.
   - Enforces `MAX_PAYLOAD_SIZE_BYTES` on serialized binary/multipart structures before persisting to storage.
2. **Dynamic Reconstitution at Execution Time**:
   - In `RequestQueue.executeRequest`, `this.reconstituteBody(options.body)` reconstitutes the serialized data back into live `FormData`, `Blob`, `File`, `ArrayBuffer`, or `URLSearchParams` objects.
   - For `FormData` bodies, automatically removes any static `Content-Type` header so the browser/fetch runtime properly generates the dynamic multipart boundary (`multipart/form-data; boundary=...`).
3. **Comprehensive Test Coverage**:
   - Updated existing test in [`RequestQueue.encryption.spec.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestQueue.encryption.spec.ts).
   - Added new test suite [`RequestQueue.multipart.spec.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestQueue.multipart.spec.ts) covering string fields, binary file/blob attachments, direct Blobs/Files, ArrayBuffers, TypedArrays, URLSearchParams, LocalStorage persistence across restarts, and payload size bounds.
4. **Verification**:
   - All 52 provider test files passed (568/568 tests green).
   - `npm run typecheck` and `npm run typecheck:providers` passed with 0 errors.
