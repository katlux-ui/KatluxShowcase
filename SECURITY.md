# Security Policy

## Supported Versions

Katlux is currently in **alpha** (`@alpha` release channel). Security fixes are applied only to the latest published alpha release of each `@katlux/*` package.

| Release Channel | Version | Supported |
| --- | --- | --- |
| `alpha` | Latest `0.1.x-alpha` | :white_check_mark: Yes |
| Older snapshots | `< latest alpha` | :x: No |

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues or discussions.**

If you discover a security vulnerability in any `@katlux/*` package or in this repository, please report it privately using one of the following channels:

1. **GitHub Security Advisories (Preferred)**: Open a private advisory at [https://github.com/katlux-ui/KatluxShowcase/security/advisories/new](https://github.com/katlux-ui/KatluxShowcase/security/advisories/new).
2. **Email**: Send details to [contact@katlux.dev](mailto:contact@katlux.dev).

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

