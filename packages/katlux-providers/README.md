# @katlux/providers

[![npm version](https://img.shields.io/badge/version-0.1.1--alpha.133-orange.svg)](https://www.npmjs.com/package/@katlux/providers)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)

Framework-agnostic data providers, multi-tier caching strategies, AEAD field/payload encryption, and searchable encryption primitives for the Katlux ecosystem.

## Installation

```bash
npm install @katlux/providers@alpha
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

## Documentation & Changelog

- **Monorepo Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase)
- **Changelog & Migration Guide**: [CHANGELOG.md](https://github.com/katlux-ui/KatluxShowcase/blob/dev/CHANGELOG.md)

## License & Trademark Policy

The code in this repository is completely free and open-source under the **Apache 2.0 License** (see [LICENSE](./LICENSE)).
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project.

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!
