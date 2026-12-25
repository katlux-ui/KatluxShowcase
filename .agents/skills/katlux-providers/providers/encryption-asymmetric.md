# Katlux Encryption Architecture: Asymmetric & Hybrid Cipher Providers

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.

---

## 1. Overview of Hybrid Asymmetric Ciphers

Asymmetric cryptography alone cannot efficiently encrypt arbitrary-sized payloads. Katlux hybrid providers combine public-key cryptography with AES-256-GCM symmetric session keys:
- The sender generates a random 256-bit AES-GCM Data Encryption Key (DEK).
- The DEK encrypts the payload.
- The recipient's public key encrypts/derives the DEK.
- Only the holder of the recipient's private key can decrypt the DEK and recover the payload.

| Provider | Asymmetric Primitive | Symmetric Primitive | Primary Use Case |
| :--- | :--- | :--- | :--- |
| `CRSAEncryptionProvider` | RSA-OAEP-4096 / 2048 | AES-GCM-256 | Single-recipient arbitrary payload encryption, user keypair delivery |
| `CECDHEncryptionProvider` | ECDH (P-256, P-384, P-521) + HKDF | AES-GCM-256 | Forward-secure ephemeral key exchange, role-based key sharing |

> [!IMPORTANT]
> **Sender Authenticity & Fail-Closed Signatures**:
> Asymmetric hybrid encryption alone provides **recipient confidentiality**, not sender authenticity. Anyone with the recipient's public key can encrypt envelopes.
> - Configure `senderSigningPrivateKey` (ECDSA) on the sender to sign outbound envelopes and `senderVerifyPublicKey` on the receiver to verify them.
> - **Fail-closed default**: Whenever `senderVerifyPublicKey` is configured, sender signature verification is **mandatory by default** (unsigned or stripped envelopes are rejected with `ERR_SENDER_SIGNATURE_MISSING` without requiring `requireSenderSignature: true`, and cannot be bypassed under `strict: true`).
> - **Signed Payload Scope**: Signatures cover the canonical envelope fields **plus** the exact bound `AAD` value (`aadValue`), intended `recipient` (recipient public key fingerprint or explicit `recipientId`), and freshness metadata (`signedAt`, `sigNonce`, and optional `signatureExpiresAt` via `signatureTtlMs` / `maxSignatureAgeMs` / `signatureClockSkewMs`).

---

## 2. `CRSAEncryptionProvider` (RSA-OAEP-4096 Hybrid)

Combines RSA-OAEP key wrapping with AES-256-GCM payload encryption.

### Basic Usage
```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm, CKeyManager } from '@katlux/providers'

// 1. Generate or import recipient keypair:
const keypair = await CKeyManager.generateRSAKeyPair(4096, 'SHA-256', true)

// 2. Sender configures provider with recipient public key (type-safe algorithm enum -> returns CRSAEncryptionProvider):
const senderCipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.RSA_OAEP_4096_AES_GCM_256,
  recipientPublicKey: keypair.publicKey
})
// Shorthand static factory / static constructor equivalents:
// const senderCipher = EncryptionProviderFactory.rsa({ recipientPublicKey: keypair.publicKey })
// const senderCipher = CRSAEncryptionProvider.create({ recipientPublicKey: keypair.publicKey })
const envelope = await senderCipher.encrypt({ secretDocument: 'Confidential content' })

// 3. Recipient configures provider with private key:
const recipientCipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.RSA_OAEP_4096_AES_GCM_256,
  recipientPrivateKey: keypair.privateKey
})
const data = await recipientCipher.decrypt(envelope)
```

---

## 3. `CECDHEncryptionProvider` (ECDH Ephemeral Hybrid)

Uses Elliptic Curve Diffie-Hellman (P-256 by default) with an ephemeral keypair per encryption operation, stretched via HKDF to derive an AES-256-GCM key.

### Basic Usage
```ts
import { EncryptionProviderFactory, EEncryptionAlgorithm, CKeyManager } from '@katlux/providers'

// 1. Recipient generates ECDH keypair:
const keypair = await CKeyManager.generateECDHKeyPair('P-256')

// 2. Sender encrypts using recipient's public key (type-safe algorithm enum -> returns CECDHEncryptionProvider):
const senderCipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.ECDH_P256_AES_GCM_256,
  recipientPublicKey: keypair.publicKey,
  curve: 'P-256'
})
// Shorthand static factory / static constructor equivalents:
// const senderCipher = EncryptionProviderFactory.ecdh({ recipientPublicKey: keypair.publicKey, curve: 'P-256' })
// const senderCipher = CECDHEncryptionProvider.create({ recipientPublicKey: keypair.publicKey, curve: 'P-256' })
// Note: `info` is a per-call encrypt/decrypt option (defaults to 'katlux-ecdh-aes-gcm'), not a constructor/factory option.
const envelope = await senderCipher.encrypt({ tenantKey: 'wrapped-bytes' }, { info: 'tenant-sharing-v1' })
// Envelope contains `epk` (ephemeral public key in JWK format)

// 3. Recipient derives matching shared secret and decrypts:
const recipientCipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.ECDH_P256_AES_GCM_256,
  recipientPrivateKey: keypair.privateKey,
  curve: 'P-256'
})
const decrypted = await recipientCipher.decrypt(envelope, { info: 'tenant-sharing-v1' })
```

---

## 4. PEM Key Import & Export (`CKeyManager`)

Katlux providers natively support standard SPKI and PKCS#8 PEM strings without third-party libraries:

```ts
import { CKeyManager } from '@katlux/providers'

// Exporting keys:
const publicPem = await CKeyManager.exportPublicKeyToPEM(keypair.publicKey)
const privatePem = await CKeyManager.exportPrivateKeyToPEM(keypair.privateKey)

// Importing keys:
const importedPubKey = await CKeyManager.importPublicKeyFromPEM(publicPem, 'RSA-OAEP', undefined, 'SHA-256')
const importedPrivKey = await CKeyManager.importPrivateKeyFromPEM(privatePem, 'RSA-OAEP', undefined, 'SHA-256')

// ECDSA signing keys:
const ecdsaPubKey = await CKeyManager.importECDSAPublicKeyFromPEM(ecdsaPubPem, 'P-256')
const ecdsaPrivKey = await CKeyManager.importECDSAPrivateKeyFromPEM(ecdsaPrivPem, 'P-256')
```
