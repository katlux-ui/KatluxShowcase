# BUG-069: Cryptographic Providers: AES-CBC Missing AAD in HMAC, RSA/ECDH Parameter Ignorance, Stream Cipher Static Salt & Plaintext Error Leakage

| Metadata | Details |
| :--- | :--- |
| **Status** | `Closed` |
| **Priority** | `P0` (Cryptographic Integrity, Ciphertext Swapping & Plaintext Leakage) |
| **Package** | `@katlux/providers` |
| **Subsystem** | Encryption Providers (`CWebCryptoAESCBCProvider`, `CRSAEncryptionProvider`, `CECDHEncryptionProvider`, `CWebCryptoStreamCipher`, `CWebCryptoEncryptionProvider`) |
| **Affected Files** | `packages/katlux-providers/services/EncryptionProvider/CWebCryptoAESCBCProvider.ts`<br>`packages/katlux-providers/services/EncryptionProvider/CRSAEncryptionProvider.ts`<br>`packages/katlux-providers/services/EncryptionProvider/CECDHEncryptionProvider.ts`<br>`packages/katlux-providers/services/EncryptionProvider/CWebCryptoStreamCipher.ts`<br>`packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External cryptographic review of `@katlux/providers` revealed severe integrity, stream cipher derivation, and information leak vulnerabilities:

1. **AES-CBC Encrypt-then-MAC Omits AAD from HMAC Tag (`CWebCryptoAESCBCProvider.ts:492-497, 571-576`)**:
   - In `CWebCryptoAESCBCProvider`:
     ```typescript
     // macPayload is computed strictly as:
     const macPayload = new Uint8Array(iv.length + ciphertextBytes.length)
     macPayload.set(iv, 0)
     macPayload.set(ciphertextBytes, iv.length)
     const tagBuffer = await subtle.sign('HMAC', macKey, macPayload)
     ```
   - Authenticated Additional Data (`aad`, such as `recordId`, field name, or tenant context) is completely omitted from the HMAC input.
   - Live penetration test demonstrated: under `strict: true`, an encrypted `iban` ciphertext from record 2 was swapped into record 1; decryption succeeded without authentication failure!
2. **RSA and ECDH Providers Completely Ignore `strict`, `aad`, and `allowedKids` (`CRSAEncryptionProvider.ts:213-260`)**:
   - Neither `CRSAEncryptionProvider` nor `CECDHEncryptionProvider` calls `_validateEnvelopeMetadata(payload, options)`.
   - Neither provider enforces `allowedKids` or `strict` envelope requirements.
   - Both providers fail to bind or authenticate `aad` when using AES-GCM data key hybrid encryption.
3. **Stream Cipher Passphrase KDF Uses Static Global Salt & Breaks Raw Base64 Keys (`CWebCryptoStreamCipher.ts:73-93`)**:
   - When resolving string keys, `CWebCryptoStreamCipher` uses a fixed global salt:
     ```typescript
     salt: textEncoder.encode('katlux:stream-cipher:kdf-salt'),
     iterations: 310_000,
     ```
   - A single precomputed rainbow table / dictionary attack is valid across every Katlux deployment worldwide.
   - Furthermore, previously valid base64-encoded raw string keys without the `base64:` prefix are now routed to PBKDF2 passphrase derivation, silently breaking existing streams with `ERR_STREAM_AUTH_FAILED`.
4. **Raw V8 `SyntaxError` Leaks Decrypted Plaintext Prefix (`CWebCryptoEncryptionProvider.ts:551`)**:
   - In `CWebCryptoEncryptionProvider.ts`:
     ```typescript
     try {
         const jsonString = textDecoder.decode(decryptedBuffer)
         return JSON.parse(jsonString)
     } finally {
         new Uint8Array(decryptedBuffer).fill(0)
     }
     } catch (err: any) {
         if (err instanceof SyntaxError) throw err
     ```
   - If `JSON.parse` fails on corrupted JSON or non-JSON plaintext, V8 throws a `SyntaxError` containing a snippet of the input: e.g. `Unexpected token 's', "secret_pas"... is not valid JSON`.
   - By throwing raw `SyntaxError` without sanitization, up to 10-20 characters of sensitive decrypted plaintext are leaked in exception logs and API error responses.

---

## 2. Root Cause Analysis

### 2.1. AES-CBC HMAC Framing Flaw
Encrypt-then-MAC requires authenticating all non-confidential metadata: `HMAC(iv || ciphertext || aad || length(aad))`. Omitting AAD permits ciphertext transposition across records.

### 2.2. Missing Envelope Validation in Asymmetric Hybrid Providers
`CRSAEncryptionProvider` and `CECDHEncryptionProvider` implement custom `decryptValue` methods that bypass the base class `_validateEnvelopeMetadata()` pipeline and fail to pass `options.aad` into AES-GCM subtle crypto decryption.

### 2.3. Hardcoded Stream Cipher Salt & String Key Ambiguity
Static salt violates fundamental cryptographic principles (NIST SP 800-132). Key strings without prefix were arbitrarily assumed to be passphrases rather than verifying base64 decoding validity.

### 2.4. Raw Exception Exposure
Re-throwing `err` when `err instanceof SyntaxError` exposes V8 internal parse error messages containing plaintext fragments.

---

## 3. Implementation Requirements

1. **Include AAD in AES-CBC Encrypt-then-MAC Tag Calculation (`CWebCryptoAESCBCProvider.ts`)**:
   - Frame the HMAC payload deterministically: `HMAC(iv || ciphertext || len(aad) || aad)`.
   - When decrypting, verify the HMAC tag against the identical AAD input before invoking AES-CBC decryption.
   - If AAD is provided or required under `strict: true`, reject mismatched ciphertexts.
2. **Wire Envelope Validation and AAD into `CRSAEncryptionProvider` & `CECDHEncryptionProvider`**:
   - Call `this._validateEnvelopeMetadata(payload, options)` in `decryptValue`.
   - Pass `additionalData` (resolved AAD) into `subtle.encrypt` and `subtle.decrypt` when hybrid-wrapping/unwrapping AES-GCM data payloads.
   - Fail closed if unsupported cryptographic parameters are passed under `strict: true`.
3. **Fix Stream Cipher Salt & Key Handling (`CWebCryptoStreamCipher.ts`)**:
   - Store and retrieve a random cryptographic salt per stream in the stream header / metadata, rather than using a fixed global salt.
   - Provide safe migration/fallback: check if a string is a valid base64-encoded 256-bit key before falling back to passphrase PBKDF2 derivation.
4. **Sanitize `SyntaxError` on Decryption JSON Parsing (`CWebCryptoEncryptionProvider.ts`)**:
   - Catch `SyntaxError` and throw a sanitized generic error: `new Error('[CWebCryptoEncryptionProvider] Decryption failed: Malformed JSON payload.')` without leaking raw input snippets in the error message or stack trace.

---

## 4. Verification & Testing Criteria

- [x] Security test: Encrypt a record field with AES-CBC and contextual AAD. Attempt to decrypt with a different record's AAD. Must reject with authentication failure.
- [x] Security test: Test RSA and ECDH providers with `strict: true` and invalid `kid` or modified `aad`. Verify rejection.
- [x] Stream cipher test: Verify unique salts are generated per stream and raw base64 string keys are imported correctly.
- [x] Plaintext leak test: Decrypt invalid JSON plaintext with `CWebCryptoEncryptionProvider`. Ensure exception message does not contain plaintext data.
- [x] Run full test suite: `npm run ai:test`.

