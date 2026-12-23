# Katlux Task & Engineering Index

> **AI Agent Notice**: This file is the single master registry. Do **not** read archive directories or past milestone files unless specifically asked. To work on an item, read **only** its linked atomic task spec file in `todo/tasks/`.

---

## 1. Feature Backlog

| ID | Status | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[TASK-006]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers`, `@katlux/toolkit` | WebSocket / SSE Real-time Reactive Provider & Tag Broadcast Architecture | [TASK-006](tasks/TASK-006-websocket-sse-reactive-provider.md) |
| `[TASK-008]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/presets`, `@katlux/showcase` | Preset Visual Playground & Live Token Export | [TASK-008](tasks/TASK-008-preset-visual-playground.md) |
| `[TASK-011]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/presets` | Investigation: Standalone Vue 3 Support Without Nuxt (CSR-Only, No SSR) | [TASK-011](tasks/TASK-011-standalone-vue3-support.md) |
| `[TASK-013]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` | Server-Side Distributed Cache Integrations (Redis, Key-Value DB, Nitro Unstorage) | [TASK-013](tasks/TASK-013-distributed-cache-integrations.md) |
| `[TASK-020]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Built-in Interactive Column Sorting UI (Single & Multi-Sort with Baseline State) | [TASK-020](tasks/TASK-020-datatable-column-sorting-ui.md) |
| `[TASK-021]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Responsive Card / Stacked Layout Mode | [TASK-021](tasks/TASK-021-datatable-mobile-card-layout.md) |
| `[TASK-022]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `@katlux/preset-modern` | KDatatable Mobile Master-Detail & Expandable Row Details Mode | [TASK-022](tasks/TASK-022-datatable-expandable-row-details.md) |
| `[TASK-064]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | Service-Agnostic Map Component (`<KMap>`) & Provider Architecture (`AMapProvider`) | [TASK-064](tasks/TASK-064-agnostic-map-component-and-provider-architecture.md) |
| `[TASK-065]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit` | Universal Video Player Component (`<KVideo>`) & Streaming Architecture | [TASK-065](tasks/TASK-065-kvideo-component-and-streaming-architecture.md) |
| `[TASK-066]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | WebRTC Real-Time Media Composable (`useWebRTC`) & Zero-Trust E2EE Stream Encryption | [TASK-066](tasks/TASK-066-webrtc-composable-and-e2ee-stream-encryption.md) |
| `[TASK-067]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/presets`, `apps/showcase` | New Presets Suite: Glassmorphic, Old-School, and Flat | [TASK-067](tasks/TASK-067-new-presets-glassmorphic-old-school-flat.md) |
| `[TASK-068]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit`, `apps/showcase` | KIcon Multi-Color Brand Icons & Dynamic Component Support | [TASK-068](tasks/TASK-068-kicon-brand-icons-and-component-support.md) |
| `[TASK-069]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit` | KGantt Mouse Drag-to-Pan (Move Timeline by Mouse Drag When Zoomed) | [TASK-069](tasks/TASK-069-kgantt-mouse-drag-to-pan-timeline.md) |
| `[TASK-070]` | `[ ] TODO` | `v0.3.0-alpha` | `apps/showcase` | Add Script Setup Sections to Component Examples Across Showcase Docs | [TASK-070](tasks/TASK-070-showcase-docs-add-script-sections-to-examples.md) |
| `[TASK-076]` | `PAUSED (Feature Freeze)` | `v0.4.0-alpha` | `apps/showcase` | Add Interactive Playground Examples to `/home/getting-started` | [TASK-076](tasks/TASK-076-getting-started-interactive-playground-examples.md) |
| `[TASK-078]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/mcp-core` | Static Pinia Store Analyzer & Reactive Variable-to-Component Flow Indexing in `@katlux/mcp-core` | [TASK-078](tasks/TASK-078-static-pinia-store-analyzer-reactive-variable-to-component-flow-.md) |
| `[TASK-081]` | `[ ] TODO` | `v0.4.0-alpha` | `@katlux/providers` (`packages/katlux-providers/**`), `@katlux/mcp-core` (`packages/katlux-mcp-core/**`), `.agents/skills/katlux-providers/**`, `apps/showcase/**` | Client-Side DataProvider Pre-Sorted Indexes, Web Worker Sorting, and Cache Synchronization | [TASK-081](tasks/TASK-081-client-side-dataprovider-pre-sorted-indexes-web-worker-sorting-a.md) |
| `[TASK-112]` | `[ ] TODO` | `v0.4.0-alpha` | tests/toolkit/**, presets/** | Create Preset Validation Tool for Built-in and 3rd-Party Custom Presets | [TASK-112](tasks/TASK-112-create-preset-validation-tool-for-built-in-and-3rd-party-custom.md) |
| `[TASK-116]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit` | KDrawer Sliding Overlay Panel Component | [TASK-116](tasks/TASK-116-kdrawer-sliding-overlay-panel.md) |
| `[TASK-117]` | `[ ] TODO` | `v0.3.0-alpha` | `@katlux/toolkit` | KColorPicker Component (Native Browser Wrapper & Swatches) | [TASK-117](tasks/TASK-117-kcolorpicker-component.md) |
| `[TASK-220]` | `[ ] TODO` | `post-opensource` | `@katlux/providers`, `block-charts`, `block-gantt` | Add progressive zoom, grouping, and windowed detail fetching for Charts, Gantt, and DataProviders | [TASK-220](tasks/TASK-220-add-progressive-zoom-grouping-and-windowed-detail-fetching-for-c.md) |
| `[TASK-220-01]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Add windowed range and progressive granularity/grouping query support to DataProviders | [TASK-220-01](tasks/TASK-220-01-add-windowed-range-and-progressive-granularity-grouping-query-su.md) |
| `[TASK-220-02]` | `[ ] TODO` | `post-opensource` | `block-charts` | Integrate progressive zoom-in detail loading and dynamic grouping into block-charts | [TASK-220-02](tasks/TASK-220-02-integrate-progressive-zoom-in-detail-loading-and-dynamic-groupin.md) |
| `[TASK-220-03]` | `[ ] TODO` | `post-opensource` | `block-gantt` | Add progressive time-scale zooming and grouping detail loading to Gantt | [TASK-220-03](tasks/TASK-220-03-add-progressive-time-scale-zooming-and-grouping-detail-loading-t.md) |
| `[TASK-221]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Standardize package-level types.ts at root of @katlux/providers | [TASK-221](tasks/TASK-221-standardize-package-level-types-ts-at-root-of-katlux-providers.md) |
| `[TASK-222]` | `[ ] TODO` | `post-opensource` | `@katlux/block-charts` | Standardize package-level types.ts at root of @katlux/block-charts | [TASK-222](tasks/TASK-222-standardize-package-level-types-ts-at-root-of-katlux-block-charts.md) |
| `[TASK-223]` | `[ ] TODO` | `post-opensource` | `@katlux/block-ecommerce` | Standardize package-level types.ts at root of @katlux/block-ecommerce | [TASK-223](tasks/TASK-223-standardize-package-level-types-ts-at-root-of-katlux-block-ecommerce.md) |
| `[TASK-224]` | `[ ] TODO` | `post-opensource` | `@katlux/preset-modern` | Standardize package-level types.ts at root of @katlux/preset-modern | [TASK-224](tasks/TASK-224-standardize-package-level-types-ts-at-root-of-katlux-preset-modern.md) |
| `[TASK-225]` | `[ ] TODO` | `post-opensource` | `@katlux/preset-dark` | Standardize package-level types.ts at root of @katlux/preset-dark | [TASK-225](tasks/TASK-225-standardize-package-level-types-ts-at-root-of-katlux-preset-dark.md) |
| `[TASK-226]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-core` | Standardize package-level types.ts at root of @katlux/mcp-core | [TASK-226](tasks/TASK-226-standardize-package-level-types-ts-at-root-of-katlux-mcp-core.md) |
| `[TASK-227]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-helper` | Standardize package-level types.ts at root of @katlux/mcp-helper | [TASK-227](tasks/TASK-227-standardize-package-level-types-ts-at-root-of-katlux-mcp-helper.md) |
| `[TASK-228]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-workflow` | Standardize package-level types.ts at root of @katlux/mcp-workflow | [TASK-228](tasks/TASK-228-standardize-package-level-types-ts-at-root-of-katlux-mcp-workflow.md) |
| `[TASK-231]` | `[x] CLOSED` | `v0.5.0-alpha` | — | Optional: Add Nitro GET-only caching and reduce cold-start CPU in showcase API handlers | [TASK-231](tasks/TASK-231-optional-add-nitro-get-only-caching-and-reduce-cold-start-cpu-in.md) |
| `[TASK-235]` | `[ ] TODO` | `post-opensource` | Test Runner | Enable parallel workers for Playwright E2E and BDD test suites | [TASK-235](tasks/TASK-235-enable-parallel-workers-for-playwright-e2e-and-bdd-test-suites.md) |
| `[TASK-240]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/block-charts` | Expose fetchAll opt-out prop across all 6 chart components and support reactive fetchAll in useChartData | [TASK-240](tasks/TASK-240-expose-fetchall-opt-out-prop-across-all-6-chart-components-and-s.md) |
| `[TASK-241]` | `[x] CLOSED` | `v0.6.0-alpha` | `@katlux/block-charts` | Surface useChartData error state across all 6 chart components | [TASK-241](tasks/TASK-241-surface-usechartdata-error-state-across-all-6-chart-components.md) |
| `[TASK-251]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-workflow` | Add token-efficient git status and per-file commit diff to workflow MCP | [TASK-251](tasks/TASK-251-add-token-efficient-git-status-and-per-file-commit-diff-to-workf.md) |
| `[TASK-252]` | `[ ] TODO` | `pre-opensource` | Repository-wide umbrella | Umbrella: Open-source readiness gate (everything to verify before going public) | [TASK-252](tasks/TASK-252-umbrella-open-source-readiness-gate-everything-to-verify-before.md) |
| `[TASK-252-01]` | `[x] CLOSED` | `pre-opensource` | Root markdown and community files | Open-source readiness: review all markdown docs and add community files | [TASK-252-01](tasks/TASK-252-01-open-source-readiness-review-all-markdown-docs-and-add-community.md) |
| `[TASK-252-02]` | `[x] CLOSED` | `pre-opensource` | Repository history and tracked files | Open-source readiness: secret, history and privacy scans and public-content decisions | [TASK-252-02](tasks/TASK-252-02-open-source-readiness-secret-history-and-privacy-scans-and-publi.md) |
| `[TASK-252-03]` | `[x] CLOSED` | `pre-opensource` | npm packages and GitHub repository settings | Open-source readiness: dependency, licence, npm and GitHub supply-chain checks | [TASK-252-03](tasks/TASK-252-03-open-source-readiness-dependency-licence-npm-and-github-supply-c.md) |
| `[TASK-252-04]` | `[x] CLOSED` | `pre-opensource` | `@katlux/mcp-workflow`, `@katlux/mcp-core`, showcase server | Open-source readiness: land or defer open security tasks and re-run security review | [TASK-252-04](tasks/TASK-252-04-open-source-readiness-land-or-defer-open-security-tasks-and-re-r.md) |
| `[TASK-252-05]` | `[x] CLOSED` | `pre-opensource` | `@katlux/providers` encryption and showcase docs | Open-source readiness: documented and tested encryption migration across Katlux versions | [TASK-252-05](tasks/TASK-252-05-open-source-readiness-documented-and-tested-encryption-migration.md) |
| `[TASK-252-06]` | `[x] CLOSED` | `pre-opensource` | Release pipeline and showcase site | Open-source readiness: clean-clone verification, release dry-run and launch sign-off | [TASK-252-06](tasks/TASK-252-06-open-source-readiness-clean-clone-verification-release-dry-run-a.md) |
| `[TASK-252-07]` | `[ ] TODO` | `opensource-announcements` | Release pipeline and showcase site | Open-source launch: verify public links, publish release, and post announcements | [TASK-252-07](tasks/TASK-252-07-open-source-launch-verify-public-links-publish-release-and-post.md) |
| `[TASK-253]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/providers`, `@katlux/toolkit` | Umbrella: Parametric automatic offline sync, online reconciliation, and conflict resolution | [TASK-253](tasks/TASK-253-umbrella-parametric-automatic-offline-sync-online-reconciliation.md) |
| `[TASK-253-01]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/providers` | Add parametric auto-flush orchestrator and WebSocket reconnect reconciliation in RequestProvider/RequestQueue | [TASK-253-01](tasks/TASK-253-01-add-parametric-auto-flush-orchestrator-and-websocket-reconnect-r.md) |
| `[TASK-253-02]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/providers` | Implement two-way offline-first IndexedDB sync and parametric conflict resolution in DataProviders | [TASK-253-02](tasks/TASK-253-02-implement-two-way-offline-first-indexeddb-sync-and-parametric-co.md) |
| `[TASK-253-03]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/toolkit` | Expose useOfflineSync composable in @katlux/toolkit and sync docs, MCP, and skills | [TASK-253-03](tasks/TASK-253-03-expose-useofflinesync-composable-in-katlux-toolkit-and-sync-docs.md) |
| `[TASK-254]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/toolkit`, `@katlux/providers` | Umbrella: Make Katlux suitable for Progressive Web Apps (PWAs) | [TASK-254](tasks/TASK-254-umbrella-make-katlux-suitable-for-progressive-web-apps-pwas.md) |
| `[TASK-254-01]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/toolkit` | Add SSR-safe PWA lifecycle composables, offline UI resilience, and Nuxt PWA/Workbox guide in @katlux/toolkit | [TASK-254-01](tasks/TASK-254-01-add-ssr-safe-pwa-lifecycle-composables-offline-ui-resilience-and.md) |
| `[TASK-254-02]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/providers` | Add PWA persistent storage, quota resilience, and cold-start E2EE cache handling in CacheProvider | [TASK-254-02](tasks/TASK-254-02-add-pwa-persistent-storage-quota-resilience-and-cold-start-e2ee.md) |
| `[TASK-254-03]` | `[ ] TODO` | `v0.6.0-alpha` | `@katlux/providers` | Add Service Worker Background Sync bridge and multi-tab queue sync in RequestQueue | [TASK-254-03](tasks/TASK-254-03-add-service-worker-background-sync-bridge-and-multi-tab-queue-sy.md) |
| `[TASK-255]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-workflow` | Research: Pluggable issue tracker gateway and custom company API plugins in workflow MCP | [TASK-255](tasks/TASK-255-research-plugin-adapter-system-for-external-issue-trackers-and-3.md) |
| `[TASK-273]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Reject falsy invalid key overrides and keyring entries instead of falling back to defaultKey | [TASK-273](tasks/TASK-273-reject-falsy-invalid-key-overrides-and-keyring-entries-instead-o.md) |
| `[TASK-274]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Validate keys/hmacKey eagerly and tighten computeBlindIndex options detection in AEncryptionProvider | [TASK-274](tasks/TASK-274-validate-keys-hmackey-eagerly-and-tighten-computeblindindex-opti.md) |
| `[TASK-275]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Replace greedy GCM/CBC substring matching with strict allow-list in EncryptionProviderFactory | [TASK-275](tasks/TASK-275-replace-greedy-gcm-cbc-substring-matching-with-strict-allow-list.md) |
| `[TASK-276]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Fail closed when senderPinEntityId is configured without senderVerifyPublicKey | [TASK-276](tasks/TASK-276-fail-closed-when-senderpinentityid-is-configured-without-senderv.md) |
| `[TASK-277]` | `[ ] TODO` | `pre-opensource` | docs | Umbrella: Sync remaining encryption documentation divergences before open source | [TASK-277](tasks/TASK-277-umbrella-sync-remaining-encryption-documentation-divergences-bef.md) |
| `[TASK-277-01]` | `[ ] TODO` | `pre-opensource` | `@katlux/mcp-helper` | Sync encryption APIs, signatures, and PBKDF2 defaults in MCP manifests | [TASK-277-01](tasks/TASK-277-01-sync-encryption-apis-signatures-and-pbkdf2-defaults-in-mcp-manif.md) |
| `[TASK-277-02]` | `[ ] TODO` | `pre-opensource` | `@katlux/providers` JSDocs & `apps/showcase` pages | Update stale PBKDF2 defaults and CKeyManager signatures in JSDocs and showcase pages | [TASK-277-02](tasks/TASK-277-02-update-stale-pbkdf2-defaults-and-ckeymanager-signatures-in-jsdoc.md) |
| `[TASK-277-03]` | `[ ] TODO` | `pre-opensource` | `.agents/skills/katlux-providers/providers/` | Fix remaining divergences in encryption skill docs | [TASK-277-03](tasks/TASK-277-03-fix-remaining-divergences-in-encryption-skill-docs.md) |
| `[TASK-278]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Fetch encrypted candidate-verification refill pages in parallel in server data providers | [TASK-278](tasks/TASK-278-fetch-encrypted-candidate-verification-refill-pages-in-parallel.md) |
| `[TASK-279]` | `[ ] TODO` | `post-opensource` | docs | Document negated-search performance characteristics on encrypted fields (MCP, showcase pages, skills) | [TASK-279](tasks/TASK-279-document-negated-search-performance-characteristics-on-encrypted.md) |
| `[TASK-280]` | `[ ] TODO` | `post-opensource` | Showcase docs | Add live example for approximate row counts and candidate verification on server-side provider docs | [TASK-280](tasks/TASK-280-add-live-example-for-approximate-row-counts-and-candidate-verifi.md) |
| `[TASK-281]` | `[ ] TODO` | `post-opensource` | `@katlux/toolkit` | Make KPagination and KDatatable honor approximate row counts from server providers | [TASK-281](tasks/TASK-281-make-kpagination-and-kdatatable-honor-approximate-row-counts-fro.md) |
| `[TASK-282]` | `[ ] TODO` | `post-opensource` | Documentation | Document key creation, protection, usage and cache safety | [TASK-282](tasks/TASK-282-document-key-creation-protection-usage-and-cache-safety.md) |
| `[TASK-282-01]` | `[ ] TODO` | `post-opensource` | MCP manifests | Add key and cache safety guidance to MCP manifests | [TASK-282-01](tasks/TASK-282-01-add-key-and-cache-safety-guidance-to-mcp-manifests.md) |
| `[TASK-282-02]` | `[ ] TODO` | `post-opensource` | Skill files | Add key and cache safety guidance to skill files | [TASK-282-02](tasks/TASK-282-02-add-key-and-cache-safety-guidance-to-skill-files.md) |
| `[TASK-282-03]` | `[ ] TODO` | `post-opensource` | Showcase documentation pages | Add key and cache safety guide to showcase documentation pages | [TASK-282-03](tasks/TASK-282-03-add-key-and-cache-safety-guide-to-showcase-documentation-pages.md) |
| `[TASK-283]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Resolve locale ambiguity of single-separator numbers (1.234 vs 1,234) in shared numeric parser | [TASK-283](tasks/TASK-283-resolve-locale-ambiguity-of-single-separator-numbers-1-234-vs-1.md) |
| `[TASK-284]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Add permanent regression tests for bucketing and verification numeric parsing parity | [TASK-284](tasks/TASK-284-add-permanent-regression-tests-for-bucketing-and-verification-nu.md) |
| `[TASK-285]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Fail closed on unclassified range-bucketed fields (explicit sensitivity required) | [TASK-285](tasks/TASK-285-fail-closed-on-unclassified-range-bucketed-fields-explicit-sensi.md) |
| `[TASK-286]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Cap bucket count for open-ended stepped ranges and tidy bucket validation edge cases | [TASK-286](tasks/TASK-286-cap-bucket-count-for-open-ended-stepped-ranges-and-tidy-bucket-v.md) |
| `[TASK-287]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Index-time k-anonymity check for shadow buckets (minimum bucket occupancy) | [TASK-287](tasks/TASK-287-index-time-k-anonymity-check-for-shadow-buckets-minimum-bucket-o.md) |
| `[TASK-288]` | `[ ] TODO` | `post opensource` | `@katlux/providers` | Fail loudly on legacy or untagged blind-index tokens at query time | [TASK-288](tasks/TASK-288-fail-loudly-on-legacy-or-untagged-blind-index-tokens-at-query-ti.md) |
| `[TASK-289]` | `[ ] TODO` | `post opensource` | `@katlux/providers` | Introduce shared coded error class for EncryptionProvider | [TASK-289](tasks/TASK-289-introduce-shared-coded-error-class-for-encryptionprovider.md) |
| `[TASK-290]` | `[ ] TODO` | `post opensource` | `@katlux/providers` | Default to POST/auto query transport when an encrypted filter is present | [TASK-290](tasks/TASK-290-default-to-post-auto-query-transport-when-an-encrypted-filter-is.md) |
| `[TASK-291]` | `[ ] TODO` | `post opensource` | `@katlux/providers` | Verify minSearchLength is enforced after normalization on both index and query paths | [TASK-291](tasks/TASK-291-verify-minsearchlength-is-enforced-after-normalization-on-both-i.md) |
| `[TASK-292]` | `[ ] TODO` | `post opensource` | `@katlux/providers` | Audit null filter rewriting (== null, != null, in/nin with null) in rewriteEncryptedFilters | [TASK-292](tasks/TASK-292-audit-null-filter-rewriting-null-null-in-nin-with-null-in-rewrit.md) |
| `[TASK-293]` | `[ ] TODO` | `post opensource` | showcase server | Review null semantics in the showcase encrypted data endpoint filter evaluator | [TASK-293](tasks/TASK-293-review-null-semantics-in-the-showcase-encrypted-data-endpoint-fi.md) |
| `[TASK-294]` | `[ ] TODO` | `post opensource` | `@katlux/providers` | Add permanent search-index performance regression test (time, tokens, memory) and run providers test and check gate | [TASK-294](tasks/TASK-294-add-permanent-search-index-performance-regression-test-time-toke.md) |
| `[TASK-295]` | `[ ] TODO` | `post opensource` | Documentation | Umbrella: Sweep stale 'high-entropy / safe' wording for national ID and phone fields | [TASK-295](tasks/TASK-295-umbrella-sweep-stale-high-entropy-safe-wording-for-national-id-a.md) |
| `[TASK-295-01]` | `[ ] TODO` | `post opensource` | MCP helper manifests | Sweep MCP manifests for stale high-entropy wording and rebuild generated data | [TASK-295-01](tasks/TASK-295-01-sweep-mcp-manifests-for-stale-high-entropy-wording-and-rebuild-g.md) |
| `[TASK-295-02]` | `[ ] TODO` | `post opensource` | Skill files | Sweep skill files for stale high-entropy wording | [TASK-295-02](tasks/TASK-295-02-sweep-skill-files-for-stale-high-entropy-wording.md) |
| `[TASK-295-03]` | `[ ] TODO` | `post opensource` | Showcase documentation pages | Sweep showcase pages and examples for stale high-entropy wording | [TASK-295-03](tasks/TASK-295-03-sweep-showcase-pages-and-examples-for-stale-high-entropy-wording.md) |
| `[TASK-296]` | `[ ] TODO` | `post-opensource` | `@katlux/providers` | Provider cleanups after loadMore/hasMore removal: stale test name and unused page option | [TASK-296](tasks/TASK-296-provider-cleanups-after-loadmore-hasmore-removal-stale-test-name.md) |
| `[TASK-297]` | `[ ] TODO` | `post-opensource` | `@katlux/block-charts` | Umbrella: Chart error-state follow-ups and doc parity | [TASK-297](tasks/TASK-297-umbrella-chart-error-state-follow-ups-and-doc-parity.md) |
| `[TASK-297-01]` | `[ ] TODO` | `post-opensource` | `@katlux/block-charts` | Early-return in chart onMouseMove handlers when dataError is set | [TASK-297-01](tasks/TASK-297-01-early-return-in-chart-onmousemove-handlers-when-dataerror-is-set.md) |
| `[TASK-297-02]` | `[ ] TODO` | `post-opensource` | `@katlux/block-charts` | Add non-fetchAll provider.error integration tests for all 6 chart components | [TASK-297-02](tasks/TASK-297-02-add-non-fetchall-provider-error-integration-tests-for-all-6-char.md) |
| `[TASK-297-03]` | `[ ] TODO` | `post-opensource` | `@katlux/mcp-helper`, `apps/showcase`, `.agents/skills/katlux-components` | Align KBarChart and KScatterChart maxZoom defaults in manifests and docs | [TASK-297-03](tasks/TASK-297-03-align-kbarchart-and-kscatterchart-maxzoom-defaults-in-manifests.md) |
| `[TASK-297-04]` | `[ ] TODO` | `post-opensource` | `.agents/skills/katlux-components` | Add Server Provider Full-Dataset & Opt-Out callout to remaining 4 chart skill docs | [TASK-297-04](tasks/TASK-297-04-add-server-provider-full-dataset-opt-out-callout-to-remaining-4.md) |
| `[TASK-298]` | `[ ] TODO` | `post-opensource` | `@katlux/showcase` | Investigate and reduce oversized client chunks in showcase build | [TASK-298](tasks/TASK-298-investigate-and-reduce-oversized-client-chunks-in-showcase-build.md) |
| `[TASK-299]` | `[ ] TODO` | `post-opensource` | `@katlux/showcase` | Clean up unconfigured google-fonts module warning in showcase | [TASK-299](tasks/TASK-299-clean-up-unconfigured-google-fonts-module-warning-in-showcase.md) |

---

## 2. Active Bugs & Defects

| ID | Priority | Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- |
| `[BUG-133]` | P2 (Medium) | `apps/showcase` encrypted datatable demo | Correct misleading zero-plaintext / zero-HMAC-key wording in encrypted datatable demo | [BUG-133](tasks/BUG-133-correct-misleading-zero-plaintext-zero-hmac-key-wording-in-encry.md) |
| `[BUG-134]` | P3 (Low) | `scripts/ai-build.mjs` | Fix box-drawing line filtering in ai-build.mjs warning extractor | [BUG-134](tasks/BUG-134-fix-box-drawing-line-filtering-in-ai-build-mjs-warning-extractor.md) |

---

## 3. Active Technical Debt

| ID | Priority | Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- |
| `[DEBT-063]` | P2 (Medium) | `@katlux/providers` | Break CKeyManager and keyRekeying circular import | [DEBT-063](tasks/DEBT-063-break-ckeymanager-and-keyrekeying-circular-import.md) |
| `[DEBT-064]` | P2 (Medium) | `@katlux/providers` | Break reencrypt modules circular import via barrel index | [DEBT-064](tasks/DEBT-064-break-reencrypt-modules-circular-import-via-barrel-index.md) |
| `[DEBT-065]` | P2 (Medium) | `@katlux/toolkit` | Resolve preset contract cross-check warnings for v-model emits and KRadiobox model prop | [DEBT-065](tasks/DEBT-065-resolve-preset-contract-cross-check-warnings-for-v-model-emits-a.md) |
| `[DEBT-066]` | P3 (Low) | Workspace package build configs | Resolve mixed named and default export Rollup warnings in unbuild bundles | [DEBT-066](tasks/DEBT-066-resolve-mixed-named-and-default-export-rollup-warnings-in-unbuil.md) |

---

## 4. Cold Storage & Archives

> **Archive Registry**: For full indexed catalogs of completed tasks, resolved bugs, technical debt items, and milestone release manifests, see the [Archive Master Index](archive/INDEX.md).

- **Archive Master Index**: [`todo/archive/INDEX.md`](archive/INDEX.md)
- **Milestone Release Archives**:
  - [v0.4.0-alpha WIP Task Index](archive/v0.4.0-alpha/INDEX.md) (with 44 closed specs in [`todo/archive/v0.4.0-alpha/tasks/`](archive/v0.4.0-alpha/tasks/))
  - [v0.3.0-alpha WIP Task Index](archive/v0.3.0-alpha/INDEX.md) (with 62 closed specs in [`todo/archive/v0.3.0-alpha/tasks/`](archive/v0.3.0-alpha/tasks/))
  - [v0.2.0-alpha Release Manifest & Task Index](archive/v0.2.0-alpha/INDEX.md) (with 65 closed specs in [`todo/archive/v0.2.0-alpha/tasks/`](archive/v0.2.0-alpha/tasks/))
  - [v0.1.1-alpha Release Manifest & Task Index](archive/v0.1.1-alpha/INDEX.md) (with 4 closed specs in [`todo/archive/v0.1.1-alpha/tasks/`](archive/v0.1.1-alpha/tasks/))
