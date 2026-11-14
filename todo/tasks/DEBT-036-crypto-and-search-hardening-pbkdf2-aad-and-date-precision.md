# DEBT-036: Cryptographic & Search Hardening: PBKDF2 DoS Defense, OWASP Iteration Limits, AAD Canonicalization & Date/Bucket Precision

| Metadata | Details |
| :--- | :--- |
| **Status** | `Closed` |
| **Priority** | `P2` (Hardening, Performance & Standard Compliance) |
| **Package** | `@katlux/providers` |
| **Subsystem** | Cryptographic Hardening / Range Bucketing / Key Management / AAD Canonicalization |
| **Affected Files** | `packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts`<br>`packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.ts`<br>`packages/katlux-providers/services/EncryptionProvider/rangeBucketing.ts`<br>`packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts`<br>`packages/katlux-providers/services/EncryptionProvider/CKeyManager.ts`<br>`packages/katlux-providers/services/EncryptionProvider/keyManager/keySignatures.ts`<br>`packages/katlux-providers/services/EncryptionProvider/keyManager/keyPinning.ts`<br>`packages/katlux-providers/services/EncryptionProvider/types/search.ts`<br>`packages/katlux-providers/services/utils/normalization.ts` |
| **Target Milestone** | `v0.4.0-alpha` |

---

## 1. Problem Statement & Audit Context

External security and architectural evaluation highlighted several secondary defects, potential DoS vectors, and precision edge-cases across search and crypto primitives:

1. **PBKDF2 Salt Exhaustion & Denial of Service Vector (`CNodeCryptoEncryptionProvider.ts:573-598`, `CWebCryptoEncryptionProvider.ts:118-140`)**:
   - In both Node and WebCrypto providers, key derivation results are cached by `(keyId, kdf, iterations, hash, salt)`.
   - When an attacker submits an incoming batch of encrypted records where each record contains a unique random salt, the cache is useless.
   - Benchmark audit: 40 distinct salted rows took 689 ms on Node; 1,000 distinct rows blocked the worker pool for ~17 seconds or synchronous event loop for ~1 minute.
   - There is no limit on the number of distinct `(salt, iteration)` derivations allowed per request or batch.
2. **PBKDF2 Iteration Ceilings Below OWASP Recommendations (`AEncryptionProvider.ts:513`, `CNodeCryptoEncryptionProvider.ts:579`)**:
   - Current OWASP guidance (2023+) recommends 600,000 iterations for PBKDF2-HMAC-SHA256.
   - The default configuration uses 310,000 iterations, and `maxAllowedIterations` defaults to 350,000.
   - If an application complies with current OWASP standards by setting `iterations: 600_000`, the provider throws `ERR_EXCESSIVE_KDF_ITERATIONS`, forcing developers to stay below recommended security thresholds.
3. **Pre-1973 Epoch Timestamp Heuristic Corrupts Historic Dates (`rangeBucketing.ts:20-24`)**:
   - `parseDateValue` uses heuristic `val < 1e11 ? val * 1000 : val`.
   - `1e11` milliseconds is ~March 1973. Any millisecond timestamp for a date before 1973 (e.g. 1960 birthdate = `-315619200000` ms) is `< 1e11`.
   - The function erroneously multiplies millisecond timestamps by 1000, turning a 1960 birthdate into year `-7616`!
4. **Timezone-Naïve Date Parsing Desynchronizes Client & Server Buckets (`rangeBucketing.ts:26-28`)**:
   - String dates without timezone offset (e.g. `'2023-05-15 00:30:00'`) are parsed using `new Date(val)`, which uses the host system's local timezone.
   - If client and server reside in different timezones, dates near midnight land in different shadow buckets, causing queries to miss stored records.
5. **Stepped Bucket String Lexicographical Sorting (`rangeBucketing.ts`)**:
   - Shadow buckets like `'100000-124999'` and `'25000-49999'` sort incorrectly under standard string sort (`'100000...'` sorts before `'25000...'`).
6. **HMAC Blind Index Input Framing Lacks Length Prefixes (`keySignatures.ts:328`)**:
   - Input format `${kid}:${field}:${type}:${normalized}` lacks length-prefixing.
   - A boundary shift (e.g. `field='a:eq', val='x'` vs `field='a', val='eq:x'`) results in identical HMAC inputs.
7. **Object Equality Values Normalize to `"[object Object]"` (`normalization.ts:112`)**:
   - Object values passed to equality filters evaluate `String(val)` into `"[object Object]"`, creating meaningless collision tokens.
8. **AAD Canonicalization Delimiter & URL Query Ambiguities (`AEncryptionProvider.ts:326-337, 448-464`)**:
   - `_bindFieldAad` constructs `|record:${recordId}|ctx:...` using raw pipe delimiters without escaping pipes inside `recordId`.
   - URL normalization strips `t` (treating it as transient tracking parameter), causing requests with query param `?t=1` to bind identically to `?t=2`.
   - When `strict: false`, AAD verification is advisory (falling back to decrypt without bound AAD).
9. **`generateAESKey` Defaults to `extractable: true` (`CKeyManager.ts:58`)**:
   - Sensitive cryptographic keys should be non-extractable by default in WebCrypto environments unless explicitly specified.
10. **Key Pinning Flow Disconnected (`keyPinning.ts`)**:
    - `verifyAndPinKey` exists in `keyPinning.ts` but is not wired into `RequestProvider` or data providers.

---

## 2. Implementation Requirements

1. **PBKDF2 Salt Derivation Throttling & Bounding**:
   - Cap maximum distinct salt derivations per batch / request (e.g. max 5 unique salt derivations per call).
   - If a batch exceeds the unique salt threshold, reject under strict mode or queue safely.
2. **Raise OWASP PBKDF2 Iteration Ceiling**:
   - Increase default `maxAllowedIterations` from 350,000 to 1,000,000 to permit OWASP-recommended 600,000 iterations.
   - Update documentation to reflect recommended iteration parameters.
3. **Fix Date Timestamp Parsing Heuristic (`rangeBucketing.ts`)**:
   - Differentiate seconds from milliseconds safely (e.g. check reasonable absolute bounds: `-62167219200000` to `253402300799000` ms). Avoid assuming any value `< 1e11` is seconds when negative or within standard millisecond epoch range.
   - Enforce UTC parsing for date strings without timezone offsets (e.g., append `'Z'` or parse components explicitly).
4. **Numeric Stepped Bucket Sorting**:
   - Provide a custom comparator or zero-padded bucket keys so numeric stepped intervals sort in true mathematical order.
5. **Length-Prefixed HMAC Framing (`keySignatures.ts`)**:
   - Implement length-prefixed encoding for blind index components: `len(kid):kid|len(field):field|len(type):type|len(val):val`.
6. **Object Equality Normalization Guard (`normalization.ts`)**:
   - Throw an explicit error or use canonical JSON serialization when an object is passed to `normalizeFilterValue` instead of producing `"[object Object]"`.
7. **AAD Canonicalization Escaping & Tracking Parameter Review**:
   - Escape delimiter characters (`|`, `:`) in `recordId` and field names during AAD generation.
   - Differentiate timestamp tracking params from user business query parameters.
8. **Default Non-Extractable AES Keys (`CKeyManager.ts`)**:
   - Update `generateAESKey` default parameter to `extractable: boolean = false`.

---

## 3. Verification & Testing Criteria

- [x] Test DoS prevention: attempt batch decryption with 50 distinct random salts; verify rate limit / cap triggers.
- [x] Test PBKDF2 with 600,000 iterations; verify it runs successfully without `ERR_EXCESSIVE_KDF_ITERATIONS`.
- [x] Test date parsing with 1960 birthdate millisecond timestamp; verify year is parsed as 1960.
- [x] Test timezone-independent parsing for `'2023-05-15 00:30:00'`.
- [x] Test HMAC input: verify `field='a:eq', val='x'` and `field='a', val='eq:x'` generate distinct blind index hashes.
- [x] Run targeted & full test suite: `npm run ai:test` (34/34 files, 699/699 tests in `EncryptionProvider` + `utils` pass; `npm run ai:check` 0 errors across all 4 monorepo targets; `npm run ai:test` full run flagged 3 pre-existing unrelated test failures + parallel-load timeout in `bug082.spec.ts` which passes 7/7 in isolation).

