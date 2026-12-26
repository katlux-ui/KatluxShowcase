# [TASK-315] Document cross-language wire-format interoperability spec, DB auto-increment AAD pitfall, and Base64 salt rules (docs, skills, MCP)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: docs (`apps/showcase/pages/**`, `packages/katlux-mcp-helper/**`, `.agents/skills/**`)
- **Type**: `Documentation`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T22:43:59.077Z
- **Updated**: 2026-12-26
- **Closed At**: 2026-12-26T00:49:18.979Z

---

## 1. Objective

Developers and AI agents integrating Katlux encryption with external non-JS microservices, backend workers, or SQL/ETL pipelines ("encrypt here, decrypt or search somewhere else") must match four non-obvious wire-format contracts that are currently implicit in implementation code: (1) `serializePlaintextToBytes` encrypts `JSON.stringify(value)` UTF-8 bytes (so string `"alice"` seals `"\"alice\""`) and `parseDecryptedJsonSafely` runs `JSON.parse()` on decrypt, causing `Malformed JSON payload` errors if an external writer seals raw unquoted UTF-8 strings; (2) field-level encryption binds canonical percent-escaped and type-tagged AAD (`aad:<base>|record:<id>|ctx:<sortedFields>|field:<name>`), which also creates a relational database `INSERT` pitfall if a client encrypts a new record before an auto-increment `id` exists (`aad:|field:email`) and later reads it back with `id: 42` (`aad:|record:42|field:email` -> GCM authentication failure); (3) `resolveSalt` only auto-decodes Base64 string inputs if prefixed with `base64:` or ending in `=`, so unpadded 12-byte or 24-byte Base64 salts from external systems are treated as UTF-8 text unless passed as `Uint8Array` or `base64:<...>`; and (4) external blind-index writers must match NFKC + locale normalization, UTF-8 byte-length `lp1` framing (`"${byteLen(kid)}:${kid}|${byteLen(field)}:${field}|${byteLen(type)}:${type}|${byteLen(val)}:${val}"`), and raw 32-byte vs derived HMAC key conventions.

---

## 2. Scope & Requirements

- Author a Cross-Language & External Service Wire-Format Interoperability specification covering JSON-encoded UTF-8 plaintext serialization, Base64 `ciphertext || 16-byte GCM tag` (and detached `tag`) + 12-byte IV rules, and `KTLXSTRM\x03` streaming format boundaries.
- Document the exact `canonical-field-v1` AAD grammar (`%`, `|`, `:`, `=`, `,` escaping; `s:`, `n:`, `b:`, `null:`, `u:`, `o:` type tags; lexicographical `aadFields` sorting) and highlight the database auto-increment primary-key `INSERT` catch-22 (recommending client-generated UUIDs prior to E2EE field encryption).
- Document `resolveSalt` string handling for unpadded Base64 salts (12-byte / 24-byte salts without trailing `=`) and instruct developers and AI agents to pass `Uint8Array` or `base64:`-prefixed strings.
- Document the exact external write/query recipe for `lp1` HMAC-SHA256 blind indexes and trigrams (recommend raw 32-byte binary HMAC keys for cross-language setups, or document the two-stage `katlux-blind-index-salt-v1` PBKDF2 -> HKDF derivation for string keys).
- Update affected showcase documentation pages under `apps/showcase/pages/**`.
- Update affected MCP helper manifests under `packages/katlux-mcp-helper/**` and rebuild generated data via `npm --workspace=@katlux/mcp-helper run build:manifests`.
- Update affected skill files under `.agents/skills/katlux-providers/**`.
- Do not mention internal task, bug, debt, or RFC IDs in any public documentation, manifest, skill, or test file.

---

## 3. Notes

Documented the cross-language wire-format interoperability specification across showcase pages, katlux-providers skills, and MCP helper manifests: JSON-encoded UTF-8 plaintext framing (serializePlaintextToBytes/parseDecryptedJsonSafely), Base64 ciphertext||16-byte GCM tag + detached tag + 12-byte IV + KTLXSTRM v3 streaming boundary, exact canonical-field-v1 AAD grammar and relational DB auto-increment primary-key INSERT pitfall (recommending client-generated UUIDv4/v7), resolveSalt unpadded 12-byte/24-byte Base64 salt rules (recommending Uint8Array or base64: prefix), and lp1 blind-index/trigram external writer recipe (raw 32-byte HMAC key vs katlux-blind-index-salt-v1 PBKDF2->HKDF). Rebuilt MCP manifests cleanly and verified npm run ai:check passes across all 13 monorepo targets.

---

## 4. Acceptance Criteria

- [x] Showcase documentation pages include a cross-language and external service interoperability specification covering JSON plaintext framing, ciphertext+tag binary layout, canonical field AAD grammar, salt encoding rules, and lp1 blind-index token generation
- [x] Showcase pages, skill files, and MCP manifests clearly warn about the client-side pre-insert auto-increment primary-key AAD mismatch and recommend client-generated immutable IDs (e.g. UUIDv4/v7) prior to field encryption
- [x] Showcase pages, skill files, and MCP manifests document `resolveSalt` behavior on unpadded 12-byte and 24-byte Base64 strings and recommend passing `Uint8Array` or `base64:`-prefixed strings for binary salts
- [x] MCP helper manifests are updated and rebuilt cleanly via `npm --workspace=@katlux/mcp-helper run build:manifests`
- [x] Skill files under `.agents/skills/katlux-providers/**` carry the interoperability specification and pitfalls
- [x] No internal task, bug, debt, or RFC IDs appear in any public documentation, manifest, skill, or test file, and `npm run ai:check` passes
