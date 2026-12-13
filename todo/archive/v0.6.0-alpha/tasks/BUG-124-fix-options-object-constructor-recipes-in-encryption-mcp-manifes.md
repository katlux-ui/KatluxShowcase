# [BUG-124] Fix options-object constructor recipes in encryption MCP manifest and extend recipe guard test

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-helper` (`packages/katlux-mcp-helper/src/data/encryption.manifest.json`), `@katlux/providers` tests
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:08:11.591Z
- **Updated**: 2026-12-13
- **Closed At**: 2026-12-13T16:14:48.375Z

---

## 1. Objective

The encryption key-type whitelisting fix corrected `providers.manifest.json` and the `encryption-symmetric.md` skill, but the hand-maintained `packages/katlux-mcp-helper/src/data/encryption.manifest.json` (served to assistants by the MCP encryption lookup tool via `src/tools/getEncryption.ts`) still ships the legacy options-object-as-key pattern:

- `CWebCryptoAESCBCProvider` recipe (~L156): `new CWebCryptoAESCBCProvider({ key: 'my-32-character-secret-key-12345' })`
- `CNodeCryptoEncryptionProvider` recipe (~L190): `new CNodeCryptoEncryptionProvider({ key: process.env.SERVER_ENCRYPTION_KEY, kid: 'server-v1' })`

The constructors expect the key as the first argument. Since key-type whitelisting landed, these recipes no longer silently derive from an empty password — they throw `ERR_INVALID_KEY_TYPE` immediately — so the security impact is closed. However, assistants querying the MCP still receive code that crashes on first use, and the CBC recipe also models a weak hard-coded literal key.

The existing recipe guard test (`packages/katlux-providers/tests/EncryptionProvider/TASK-134-key-validation-and-routing.spec.ts`, "MCP manifest recipes use canonical ...") only inspects `providers.manifest.json`, which is why `encryption.manifest.json` regressions went undetected.

---

## 2. Scope & Requirements

- packages/katlux-mcp-helper/src/data/encryption.manifest.json — rewrite the `CWebCryptoAESCBCProvider` and `CNodeCryptoEncryptionProvider` recipes (and audit every other recipe/snippet in the file) to use `EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.*, key, ... })`, the named factories (`.aesCbc()`, `.node()`), `<Class>.create(options)`, or the 2-arg `new <Class>(key, options)` form
- Replace hard-coded literal keys in recipes with server-only env / runtime config or async session-key callbacks, consistent with `encryption-symmetric.md`
- Extend the manifest recipe guard test (or add a dedicated mcp-helper test) to scan ALL `packages/katlux-mcp-helper/src/data/*.manifest.json` recipes/snippets and fail on `new C<Provider>(\s*{` for every symmetric provider (`CWebCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, `CNodeCryptoEncryptionProvider`)
- Cross-check showcase pages (`apps/showcase/pages/providers/**`) and `.agents/skills/katlux-providers/**` for the same pattern and fix any remaining occurrences

---

## 3. Notes

This task is a subtask of TASK-250.

Found during verification of the external security review follow-ups. Remaining low-severity sibling observation (not in scope here): `CTreeClientDataProvider._decryptedNodeMap` is hard-coded to `CLruMap(5000)` and ignores `encryption.maxDecryptedCacheSize`; correctness is covered by on-demand decryption but the setting does not fully apply to tree providers — track separately if desired.

---

## 4. Acceptance Criteria

- [x] `encryption.manifest.json` contains no `new CWebCryptoAESCBCProvider({`, `new CNodeCryptoEncryptionProvider({`, or `new CWebCryptoEncryptionProvider({` usages; CBC and Node recipes use the canonical factory or 2-arg constructor form
- [x] No recipe in any MCP manifest uses a hard-coded literal encryption key
- [x] Guard test covers every `*.manifest.json` in `packages/katlux-mcp-helper/src/data/` and fails when an options object is passed as a symmetric provider constructor's first argument (verified by temporarily reintroducing the old recipe)
- [x] Showcase pages and skill files audited; any remaining options-object constructor examples corrected
- [x] `npm --workspace=@katlux/mcp-helper run build:manifests`, `npm run ai:test`, and `npm run ai:check` pass
