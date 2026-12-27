# [TASK-318] Create "Why Katlux" Showcase Page (/home/why-katlux)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `apps/showcase` (`apps/showcase/pages/home/why-katlux.vue`)
- **Type**: `Feature`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-27T03:28:07.300Z
- **Updated**: 2026-12-27
- **Closed At**: 2026-12-27T03:47:10.575Z

---

## 1. Objective

Across modern web development, engineering teams routinely have to stitch together disconnected layers—a UI component library, a separate data-fetching and table/tree state layer, ad-hoc CSS theming overrides, custom caching and offline mutation glue, bespoke encryption wrappers, and unstructured AI prompt instructions—paying a continuous integration and maintenance tax across all of them.

While the root landing page (`apps/showcase/pages/index.vue`) introduces Katlux's high-level pillars and quick-start snippets, prospective developers, tech leads, and architects evaluating Katlux lack a dedicated **"Why Katlux"** page (`/home/why-katlux`) that clearly articulates **why they should adopt Katlux** to solve these universal web engineering challenges instead of assembling a fragmented DIY stack.

Without a focused technical value-proposition page in the Home navigation, evaluators can easily mistake Katlux for "just another UI component library" and miss its full-stack architectural advantages:
1. **AI-Native, Context-Lean Engineering (MCP Tooling + Modular Skills)**: On-demand polymorphic MCP lookups (`katlux_query`, `katlux_inspect_project`), pre-delivery template/contract validation (`katlux_validate_code`), scaffolding (`katlux_scaffold`), and uniform `ADataProvider` component contracts let AI coding assistants fetch only the exact schemas and project slices needed for a task—keeping context focused and eliminating hallucinated props (note: do not quote fixed token numbers, as token consumption varies by task and AI agent).
2. **Unified Stacked Runtime Presets & Multi-Tenant White-Labeling**: Zero-copy priority preset cascades (e.g. `['brand', 'dark', 'modern']` -> `default`) combine 350+ CSS custom property tokens (`[data-preset~="<name>"]`) with selective per-component DOM template overrides (`usePresetComponent`) across 38 explicit preset contracts—resolvable dynamically per tenant via `app.config.ts` or SSR cookies without `!important` wars or hydration flashes.
3. **Headless Reactive `ADataProvider` Engine, 7-Tier Isomorphic Caching & Offline Queues**: One consistent data contract binds `KDatatable`, `KTree`, `KCombobox`, `KTreePicker`, `KDataIterator`, `KGantt`, `KCompositeInput`, and chart/e-commerce blocks across in-memory, progressive batch-ingesting, and backend-offloaded REST/RPC providers—with 7 cache tiers (`Memory`, `BrowserSession`, `LocalStorage`, `IndexedDB`, `Cookie`, `ServerSession`, `Application`), SSR request isolation, in-flight deduplication, tag-based cache invalidation, viewport virtualization (`useVirtualDataset`), and persistent offline mutation queues (`RequestQueue`).
4. **Zero-Dependency Native End-to-End & Searchable Encryption**: Built-in Web Crypto (`crypto.subtle`) and Node `node:crypto` binary-interoperable ciphers (`AES-GCM-256`, forward-secure `ECDH + HKDF + AES-GCM`, `RSA-OAEP-4096`, chunked `CWebCryptoStreamCipher`), non-extractable key management (`CKeyManager`), TOFU key pinning, in-flight `RequestProvider` payload encryption, and zero-bulk-plaintext client/server filtering via `CSearchIndex` (HMAC-SHA256 blind indexes, trigrams, range buckets, and automatic viewport-scoped decrypted row eviction).
5. **Cohesive Zero-Boilerplate DX, Enterprise Accessibility & Composable Domain Blocks**: Auto-imported `K*` components, `C*` providers, `E*` enums, and `use*` composables (`useKatluxForm` with Standard Schema/Zod, `useDataProvider`, `useToast`, `useKatluxI18n` with 23+ locales), WAI-ARIA keyboard/focus accessibility, ready-made chart and e-commerce layout blocks, and Apache-2.0 open-source licensing.

---

## 2. Scope & Requirements

- Create `apps/showcase/pages/home/why-katlux.vue` (and a lightweight 301 redirect page at `apps/showcase/pages/why-katlux.vue` -> `/home/why-katlux`) built with Katlux components (`KGrid`, `KPanel`, `KTabs`/`KTabItem`, `KAccordion`/`KAccordionItem`, `KButton`, `CodeBlock`) and design tokens.
- Structure the page into clear, scannable developer-focused sections that frame the problems as universal web-development challenges (without narrowing them to Vue/Nuxt teams and without quoting hardcoded AI token numbers): (a) Hero & Executive Summary ("Why Developers Choose Katlux"), (b) Deep-Dive Cards/Tabs on the 5 Core Technical Differentiators (AI-Native MCP Tooling, Stacked Runtime Presets & Template Overrides, Unified `ADataProvider` & 7-Tier Caching/Offline Queue, Native Zero-Dependency E2EE & Searchable Ciphertext, and Cohesive Zero-Boilerplate Enterprise DX & Domain Blocks), (c) Side-by-side "Manual Glue Code vs. With Katlux" `<CodeBlock>` comparisons (wiring paginated, cached, searchable data + runtime theme switching vs. fragmented web boilerplate), (d) Architectural Capability Matrix comparing a unified Katlux stack against a stitched DIY web stack (neutral architectural comparison without naming third-party libraries), and (e) "When Katlux Shines Most" target use-case cards (Multi-tenant & white-label SaaS, Data-intensive web dashboards, Privacy/regulated zero-trust web apps, AI-accelerated web engineering teams) with deep links to `/presetting`, `/providers`, `/providers/request/encryption`, `/blocks`, `/mcp`, and `/home/getting-started`.
- Register `{ "label": "Why Katlux", "path": "/home/why-katlux" }` in `apps/showcase/assets/data/navigation.json` under the `"home"` section right after `"Introduction"`, and add a "Why Katlux" CTA button or prominent link on `apps/showcase/pages/index.vue` while preserving existing landing-page BDD expectations.
- Add unit test `tests/pages/why-katlux.test.ts` and Playwright-BDD feature `docs/features/home/why-katlux.feature` (reusing or extending step definitions under `tests/bdd/steps/`) to verify rendering, section headings, and navigation links across presets.

---

## 3. Notes

Editorial constraints: (1) Never cite fixed AI token counts on the "Why Katlux" page—token consumption depends on the specific task, model, and AI workflow. (2) Frame the underlying architectural problems as universal modern web development challenges rather than problems unique to Vue/Nuxt teams.

Verification results:
- `node scripts/audit-bdd-steps.mjs`: PASSED (9 files checked)
- `npm run ai:check`: PASSED (0 errors across all 13 monorepo targets + ESLint)
- `npm run ai:test`: PASSED (535 test files / 3,987 tests passed, including `tests/pages/why-katlux.test.ts`)
- `npm run build:showcase` & `npm run build -w @katlux/providers`: PASSED
- `PORT=3018 npm run ai:test:bdd -- --grep "@home"`: PASSED (13/13 scenarios passed, including all 4 scenarios in `docs/features/home/why-katlux.feature` and `docs/features/home/landing-page.feature`)

---

## 4. Acceptance Criteria

- [x] `apps/showcase/pages/home/why-katlux.vue` renders the "Why Katlux" page (with `apps/showcase/pages/why-katlux.vue` redirecting cleanly to `/home/why-katlux`) covering the five core adoption pillars: AI/MCP-native workflow, stacked runtime presets & white-labeling, unified `ADataProvider` & 7-tier caching/offline queue, zero-dependency native E2EE & searchable encryption, and Nuxt 3 zero-import enterprise DX.
- [x] Includes side-by-side "Manual Glue Code vs. With Katlux" `<CodeBlock>` examples, a neutral architectural capability matrix (comparing a unified Katlux stack against a stitched DIY stack without naming or disparaging third-party libraries), and target use-case cards with working deep links to `/presetting`, `/providers`, `/providers/request/encryption`, `/blocks`, `/mcp`, and `/home/getting-started`.
- [x] `apps/showcase/assets/data/navigation.json` includes `"Why Katlux"` (`"/home/why-katlux"`) in the `"home"` sidebar menu right after `"Introduction"`, and `apps/showcase/pages/index.vue` exposes a clear CTA/link to `/home/why-katlux` without breaking existing `docs/features/home/landing-page.feature` scenarios.
- [x] Adheres strictly to Katlux SFC and styling standards (`<template lang="pug">`, `<script setup lang="ts">`, `<style lang="scss" scoped>`, CSS custom property tokens only with zero inline `style` attributes, zero top-level imports for auto-imported `K*`/`C*`/`E*` symbols, centralized types if needed, and clean rendering across `default`, `modern`, `dark`, and `['dark', 'modern']` presets).
- [x] Unit test `tests/pages/why-katlux.test.ts` and Playwright-BDD specification `docs/features/home/why-katlux.feature` verify page headings, pillar sections, and navigation links with strict assertions (no silent `isVisible()` guards and no internal task IDs in public showcase pages or test files).
- [x] `npm run ai:check`, `npm run ai:test`, and `npm run ai:test:bdd` pass cleanly.
