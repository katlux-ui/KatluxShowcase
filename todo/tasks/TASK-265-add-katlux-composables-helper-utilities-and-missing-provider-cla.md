# [TASK-265] Add Katlux composables, helper utilities, and missing provider classes to katlux_query

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-helper` (`packages/katlux-mcp-helper/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:40:02.989Z

---

## 1. Objective

katlux_query in packages/katlux-mcp-helper/src/tools/query.ts fails on all Katlux composables and utility helpers (such as useDataProvider, useVirtualDataset, useKatluxForm, useKatluxI18n, useFilterLogic, useSortLogic, useDebounce, useRequestProvider, useRequestQueue, sanitizeHtml, PresetResolver). Furthermore, providers.manifest.json omits several core classes (CFlatServerDataProvider, RequestQueue, KatluxIndexedDB, CacheProvider tiers, CSearchIndex, CRSAEncryptionProvider, CWebCryptoAESCBCProvider, AEncryptionProvider, CWebCryptoStreamCipher), rejects provider:all, and block component manifests only contain single-word stub examples.

---

## 2. Scope & Requirements

- Add a generated composables and helper functions manifest to packages/katlux-mcp-helper/scripts/manifests/ and wire composable:/helper: resolution into packages/katlux-mcp-helper/src/tools/query.ts
- Complete providers.manifest.json coverage (including provider:all listing) and add working Pug + DataProvider examples for chart and ecommerce block components in componentsManifest.mjs

---

## 3. Acceptance Criteria

- [ ] katlux_query supports composable:<Name> and helper:<Name> (plus prefixless auto-detection for use* composables) backed by a generated composables/helpers manifest covering toolkit and provider composables and utilities.
- [ ] providers.manifest.json includes all missing provider, cache, queue, IndexedDB, search-index, and cipher classes and supports provider:all / provider:list summary queries.
- [ ] components.manifest.json replaces single-word stub examples on block components (charts and ecommerce) with complete working Pug + DataProvider usage snippets.
- [ ] Manifest build script (build:manifests) and unit tests verify composable, helper, provider:all, and block component queries without touching node_modules.
