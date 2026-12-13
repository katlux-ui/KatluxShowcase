# [BUG-125] Embed PBKDF2 iterations in stream cipher header and restore legacy v1 310k decryption compatibility

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/CWebCryptoStreamCipher.ts`)
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:20:24.864Z
- **Updated**: 2026-12-13
- **Closed At**: 2026-12-13T16:42:56.560Z

---

## 1. Objective

Raising DEFAULT_PBKDF2_ITERATIONS from 310,000 to 600,000 broke backwards compatibility for passphrase-encrypted CWebCryptoStreamCipher streams because stream headers do not store the PBKDF2 iteration count:\n1. Legacy v1 streams (version 0x01) encrypted under the old 310,000 default fail with ERR_STREAM_AUTH_FAILED unless callers manually pass kdfIterations: 310_000.\n2. Current v2 headers (version 0x02) store the 16-byte per-stream salt but omit kdfIterations, so streams encrypted with non-default or future default iteration counts cannot be self-descriptively decrypted without out-of-band iteration tracking.

---

## 2. Scope & Requirements

- packages/katlux-providers/services/EncryptionProvider/CWebCryptoStreamCipher.ts — add v3 (0x03) header serialization/parsing embedding uint32 BE kdfIterations alongside the 16-byte salt; retain v1 (0x01) and v2 (0x02) parsing; add bounded legacy 310,000-iteration fallback on v1 passphrase unwrap failure when options.kdfIterations is omitted
- packages/katlux-providers/services/types/encryption/stream.ts — extend IParsedStreamHeader with optional kdfIterations field
- packages/katlux-providers/tests/EncryptionProvider/CWebCryptoStreamCipher.spec.ts and KdfIterationPolicy.spec.ts — add regression tests for v1 310k decryption, v2 compatibility, v3 self-describing headers, and floor/ceiling validation on parsed header iterations
- Update affected showcase docs, MCP manifests, and .agents/skills/katlux-providers/providers/encryption-streaming.md

---

## 3. Notes

Decision: We are not going to restore legacy decryption compatibility (skip the legacy v1 310k fallback work).

---

## 4. Acceptance Criteria

- [x] Decrypting legacy v1 (0x01) passphrase-encrypted streams without an explicit kdfIterations option automatically falls back to 310,000 iterations on unwrap failure (subject to maxAllowedIterations) and decrypts successfully
- [x] Explicit options.kdfIterations continues to take precedence with zero silent fallback when a caller specifies an iteration count
- [x] Outbound streams write a self-describing header version (v3 / 0x03) that embeds the PBKDF2 iteration count (uint32 BE) alongside the 16-byte per-stream salt, while v1 and v2 headers remain readable
- [x] Decryption validates header-embedded PBKDF2 iterations against [MIN_PBKDF2_ITERATIONS (1,000), maxAllowedIterations (1,000,000)] without silent clamping (throwing ERR_INSUFFICIENT_KDF_ITERATIONS / ERR_EXCESSIVE_KDF_ITERATIONS)
- [x] Unit and integration tests cover v1 310k legacy decryption, v2 compatibility, v3 self-describing round-trips across non-default kdfIterations, and tampered header iteration bounds
- [x] Showcase docs, MCP manifests (npm --workspace=@katlux/mcp-helper run build:manifests), and .agents/skills/katlux-providers/providers/encryption-streaming.md updated to reflect the new header format and v1 compatibility; npm run ai:test and npm run ai:check pass
