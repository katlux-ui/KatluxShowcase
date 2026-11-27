# [TASK-135] SECURITY: Prevent prototype-pollution / Object.prototype kid lookup in keyring

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: @katlux/providers
- **Type**: `bug`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:42:19.212Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T15:42:02.243Z

---

## 1. Objective

Key ID (`kid`) in the encryption envelope is resolved through the JavaScript object prototype, allowing forged data with `kid: "toString"` to be accepted as authentic.

- The keyring is a plain object and key lookup uses `keyring[kid]`.
- `keyring['toString']` returns `Object.prototype.toString`, which the library mistakes for a key-provider function, invokes it, and uses the resulting constant string (`"[object Undefined]"`) as the password—a value known to anyone.
- Live test findings:
  1. A victim with a single real key in their keyring decrypted a forged stream produced by an attacker with `kid: "toString"` as authentic.
  2. The key migration tool (`reencryptKeyring`) decrypted the forged envelope and re-encrypted it with the real target key (even with `strict` enabled), causing a strict client to accept the attacker's payload after migration.
  3. AES providers are only partially protected by the default `allowedKids` list; in an empty keyring + default key setup, the forged envelope still opens.

Affected Files:
- `CWebCryptoStreamCipher.ts:511-515`
- `reencrypt/reencryptKeyring.ts:233`
- `AEncryptionProvider.ts:381`

---

## 2. Scope & Requirements

@katlux/providers stream cipher, reencryptKeyring, AEncryptionProvider

---

## 3. Notes

Wave 1 (Unified Crypto Core) — Audit also uncovered `RequestProvider.ts:37` (`enc.keys && enc.keys[kid]`). All keyring lookups must route through one canonical helper rather than per-file plain-object indexing.

---

## 4. Acceptance Criteria

- [x] Use Object.hasOwn or a Map for keyring kid lookups in CWebCryptoStreamCipher.ts, reencryptKeyring.ts, and AEncryptionProvider.ts.
- [x] Reject any envelope whose kid is not an own property of the keyring (e.g., kid: "toString").
- [x] Add unit tests covering prototype property kid injection across stream cipher, reencryptKeyring, and AES providers.
- [x] Fix the additional prototype-lookup site in RequestProvider.ts:37 (enc.keys && enc.keys[kid]) alongside AEncryptionProvider, CWebCryptoStreamCipher, reencryptKeyring, and asymmetric keyring helpers.
- [x] Centralize keyring kid lookup into one shared lookupKeyringEntry(keyring, kid) / Map-backed helper enforcing Object.hasOwn and rejecting prototype keys (__proto__, constructor, prototype, toString).
