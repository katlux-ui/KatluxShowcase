# [DEBT-035] Modularize `CKeyManager` into Domain-Specific Submodules with Backward-Compatible Facade

- **Status**: `[x] CLOSED`
- **Priority**: `P2`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`CKeyManager`)
- **Created**: `2026-11-09`

---

## 1. Summary & Context

[`CKeyManager.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CKeyManager.ts) has grown to **2,483 lines**, making it the single largest source file in the repository. As cryptographic capabilities were incrementally introduced across releases (atomic key wrapping, passphrase re-keying, TOFU key pinning, and multi-KID blind indexing), all static utility functions were appended directly onto the monolithic `CKeyManager` class.

This monolithic layout causes several operational and maintenance drawbacks:
1. **High Token & Context Consumption**: Even bounded file reads by developers and AI agents require scrolling across 9 completely unrelated cryptographic domains.
2. **MCP Tool Truncation**: Because `CKeyManager` is referenced across 50+ files in the repository, architectural cross-stack inspection queries (`katlux_inspect_project`) quickly hit the ~800-token output limit.
3. **Violation of Single Responsibility**: Low-level binary encoding, asymmetric key serialization, PBKDF2/HKDF derivation, ECDSA access grants, user keypair rekeying, and TOFU attestation verification all share one giant class body.

---

## 2. Proposed Architecture: Facade Pattern

Refactor `CKeyManager.ts` into a lightweight facade (~150–200 lines) that delegates static calls to focused, domain-specific submodules located in `packages/katlux-providers/services/EncryptionProvider/keyManager/`:

```
packages/katlux-providers/services/EncryptionProvider/
├── CKeyManager.ts                        <-- Lightweight public facade (~150-200 lines)
└── keyManager/
    ├── index.ts                          <-- Re-exports all submodule functions
    ├── encodingUtils.ts                  <-- randomBytes, toBase64, fromBase64, resolveSalt (~85 lines)
    ├── symmetricKeys.ts                  <-- generateAESKey, exportAESKey, importAESKey (~65 lines)
    ├── asymmetricKeys.ts                 <-- RSA/ECDH keypairs, JWK & PKCS#8/SPKI PEM import/export (~270 lines)
    ├── keyWrapping.ts                    <-- AES-KW, AES-GCM, RSA-OAEP wrap & ADEK/HMAC sharing (~290 lines)
    ├── keyDerivation.ts                  <-- PBKDF2 & HKDF-Expand pipelines, deriveAuthAndEncryptionKeys (~270 lines)
    ├── keySignatures.ts                  <-- ECDSA signing, fingerprints, blind index HMAC & grants (~400 lines)
    ├── keyRekeying.ts                    <-- Multi-user zero-knowledge keypair rekeying (~480 lines)
    ├── keyPinning.ts                     <-- TOFU key pinning & reset attestation protocol (~450 lines)
    └── blindIndexKeyring.ts              <-- Multi-KID blind index candidate resolution (~130 lines)
```

### Guarantees
- **100% Backward Compatibility**: `CKeyManager` preserves all existing static method signatures, parameter defaults, and return types. Downstream consumers (encryption providers, test suites, and Nuxt showcase pages) require zero changes.
- **Tree-Shaking**: Direct imports from `@katlux/providers` subpaths or internal modules become possible for consumers needing only specific subroutines without bundling the entire attestation or re-keying engine.

---

## 3. Affected Files

- `packages/katlux-providers/services/EncryptionProvider/CKeyManager.ts`
- `packages/katlux-providers/services/EncryptionProvider/keyManager/` (new directory with 9 domain submodules)

---

## 4. Acceptance Criteria

- [x] Create `packages/katlux-providers/services/EncryptionProvider/keyManager/` with modular files partitioned by domain.
- [x] Refactor `CKeyManager.ts` into a clean facade delegating to the submodules, reducing the main file size to under 250 lines.
- [x] Preserve 100% backward compatibility: all existing public static methods on `CKeyManager` remain available with identical signatures.
- [x] All 48 existing unit tests in `CKeyManager.spec.ts` pass without modifications.
- [x] All dependent provider test suites (`CRSAEncryptionProvider.spec.ts`, `CECDHEncryptionProvider.spec.ts`, `CWebCryptoStreamCipher.spec.ts`, `CWebCryptoAESCBCProvider.spec.ts`, `passphrase-rekeying.spec.ts`, etc.) pass without modifications.
- [x] `npm run ai:check` reports 0 TypeScript compilation errors.

