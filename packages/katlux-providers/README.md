# @katlux/providers

[![npm version](https://img.shields.io/badge/version-0.1.1--alpha.138-orange.svg)](https://www.npmjs.com/package/@katlux/providers)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)

Framework-agnostic data providers, multi-tier caching strategies, AEAD field/payload encryption, and searchable encryption primitives for the Katlux ecosystem.

> **Alpha Software:** This package is currently in public alpha (`@alpha` dist-tag). APIs and cryptographic formats may evolve between releases — see [SECURITY.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/SECURITY.md) for the cryptographic notice and audit status. Always install using `@alpha`.

## Installation

```bash
npm install @katlux/providers@alpha
```

## Quick Usage

```ts
import { CFlatClientDataProvider } from '@katlux/providers'

const provider = new CFlatClientDataProvider({ pageSize: 10 })

await provider.setData([
  { id: 1, name: 'Ada Lovelace', role: 'Architect' },
  { id: 2, name: 'Alan Turing', role: 'Researcher' },
])
```

## Architecture Highlights

- **Flat & Tree Data Providers**:
  - Client-side: `CFlatClientDataProvider`, `CAPIFlatClientDataProvider` (with `batchSize` & `batchLoad: "onDemand"`), `CTreeClientDataProvider`
  - Server-side: `CFlatServerDataProvider`, `CAPIFlatServerDataProvider`, `CTreeServerDataProvider`
- **Multi-Tier Caching (`ECacheStrategy`)**:
  - `CApplicationCache`, `CSessionCache`, `CCookieCache`, `CLocalStorageCache`, `KatluxIndexedDB` with timerless watermark eviction and SSR tenant isolation.
- **Cryptographic & Searchable Encryption Suite**:
  - `CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, `CKeyManager` (keyring rotation, TOFU key pinning, JCS grant signing, streaming AEAD).
  - Blind index (`CSearchIndex`), trigram substring search, and range bucketing with minimum bucket width guards.
- **Vue 3 Reactive Bridges**:
  - `useDataProvider(provider)` and `useVirtualDataset(...)` composables for reactive binding and virtual scroll windowing.

## Encryption Format Evolution & Migration Policy

Katlux encryption formats are **not frozen** during `@alpha` and may change between alpha releases (for example, KDF iteration defaults, AAD binding requirements, or blind-index framing). For every format change:

- **Migration Path Guaranteed**: Each release that changes the encrypted data format is flagged with `[Encryption Format]` in [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md) and ships with a documented, tested migration path via `reencryptDataset` / `reencryptBatch` and `CKeyManager`.
- **Self-Describing Envelope Metadata**: Persisted envelopes retain `alg`, `kid`, `kdf`, `iter`, `salt`, `aad`, and `aadScheme` (plus `*_bidx_version` / `*_bidx_scheme` for searchable columns) so previous-alpha records can be decrypted and upgraded in place.
- **Zero-Downtime Upgrade Flow**: Keep legacy decryption keys in your `keyring` (and legacy HMAC keys as `'search-only'` in `IBlindIndexKeyring`), run `reencryptDataset({ dryRun: true, ... })` first, then migrate in cursor-resumable batches before retiring older keys.

See [SECURITY.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/SECURITY.md) and the **Migrating Encrypted Data Between Katlux Versions** guide in the showcase (`/providers/encryption/migration`).

## Documentation & Changelog

- **Monorepo Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Changelog & Migration Guide**: [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md)
- **Security & Alpha Crypto Policy**: [SECURITY.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/SECURITY.md)

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License** (see [LICENSE](./LICENSE)).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!
