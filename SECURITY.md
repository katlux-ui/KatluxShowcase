# Security Policy

## Supported Versions

Katlux is currently in **alpha** (`@alpha` release channel). Security fixes are applied only to the latest published alpha release of each `@katlux/*` package.

Always install and run packages using the `@alpha` tag (for example `npm install @katlux/toolkit@alpha` and `npx @katlux/toolkit@alpha katlux-ai-init --all`). Unversioned `npm install @katlux/toolkit` or `npx @katlux/toolkit` commands resolve to the npm `latest` dist-tag (`0.1.0-beta.0`), which is an unsupported legacy snapshot.

| Release Channel | Version | Supported |
| --- | --- | --- |
| `alpha` (`@alpha`) | Latest `0.1.x-alpha` | :white_check_mark: Yes |
| Legacy `latest` / older snapshots | `0.1.0-beta.0` / `< latest alpha` | :x: No |

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues or discussions.**

If you discover a security vulnerability in any `@katlux/*` package or in this repository, please report it privately via email:

1. **Email (Preferred)**: Send details to [contact@katlux.dev](mailto:contact@katlux.dev).

### What to Include

- Affected package(s) and version(s)
- A clear description of the vulnerability and potential impact
- Minimal reproduction steps or a proof-of-concept
- Any suggested remediation, if known

### Response & Disclosure Timeline

- **Acknowledgment**: Within **48 hours** of receipt.
- **Initial Assessment**: Within **5 business days**, including severity triage and next steps.
- **Coordinated Disclosure**: We ask that you allow reasonable time for us to investigate, develop, and publish a fix before disclosing the issue publicly. We will credit reporters in release notes unless anonymity is requested.

---

## Cryptographic Notice & Audit Status (`@katlux/providers`)

`@katlux/providers` includes client-side Authenticated Encryption with Associated Data (AEAD), blind indexing, and searchable encryption utilities.

> **Important Disclaimer:**
> - **Alpha Software**: All cryptographic features in `@katlux/providers` are currently in **alpha** and subject to breaking API or format changes.
> - **No Independent Audit**: **An independent third-party cryptographic audit has NOT been completed.** Do not rely on these features for high-assurance, mission-critical, or regulated production workloads without conducting your own security review.

### Threat-Model Boundaries

- **Key Management**: Client-side AEAD relies on the host application to securely generate, store, rotate, and protect encryption keys. Compromise of the client environment or key material compromises encrypted data.
- **Blind Indexing & Searchable Encryption**: Blind indexes and searchable encryption tokens intentionally trade off strict indistinguishability for queryability. A compromised or honest-but-curious server may observe equality patterns, frequency distributions, or query access patterns on indexed fields.
- **Transport & Runtime**: Client-side encryption does not replace TLS, authentication, authorization, or standard web application security controls (such as XSS and CSRF protections).

### Alpha Encryption Format & Migration Policy

The Katlux encrypted envelope (`IEncryptedPayload`), KDF defaults, AAD binding scheme, streaming header format, and blind-index token format are **not frozen** during the `@alpha` phase and may change between alpha releases.

Whenever a release modifies the encrypted data format:
1. **Self-Describing Envelope Metadata**: Stored envelopes retain the metadata required to decrypt and upgrade historical records—algorithm (`alg`), key identifier (`kid`), KDF parameters (`kdf`, `iter`, `salt`), AAD binding & scheme (`aad`, `aadScheme`), and blind-index / trigram version & scheme columns (`*_bidx_version`, `*_bidx_scheme`, `*_trigrams_version`, `*_trigrams_scheme`).
2. **Supported & Tested Migration Path**: Every format change ships with a documented, regression-tested upgrade path using `reencryptDataset` / `reencryptBatch`, `CKeyManager` key rotation, and blind-index re-tokenization (supporting dry-run validation, cursor resumption, and optimistic concurrency conflict handling).
3. **Changelog Flagging**: Releases that alter the encrypted data format are explicitly tagged with `[Encryption Format]` in [CHANGELOG.md](./CHANGELOG.md), alongside upgrade instructions in the [Migrating Encrypted Data Between Katlux Versions](./apps/showcase/pages/providers/encryption/migration.vue) guide.


