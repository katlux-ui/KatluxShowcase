<template lang="pug">
.page-why-katlux
	section.hero-banner
		.hero-badge
			KatluxLogo.badge-icon(variant="icon" size="sm")
			span.hero-badge-text Modern Web Architecture
		h1.hero-title Why Katlux
		p.hero-subtitle Across modern web development, teams routinely stitch together disconnected UI kits, data-fetching wrappers, ad-hoc CSS overrides, custom caching layers, encryption utilities, and unstructured AI prompts. Katlux unifies these layers behind #[strong cohesive, zero-boilerplate contracts].
		KGrid(gap="1rem" justify="center" align="center" wrap="wrap")
			KButton(type="primary" href="/home/getting-started" size="large") Getting Started
			KButton(type="light" href="/home/install" size="large") Install Katlux

	KGrid(direction="column" gap="3rem")
		//- Five Core Technical Differentiators
		section.pillars-section
			h2.section-heading Five Architectural Advantages
			p.section-subheading Built to remove the recurring integration tax between interface rendering, data transport, theming, security, and AI-assisted development.

			.pillars-grid
				KPanel.pillar-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.icon-ai 🤖
							h3.pillar-title AI-Native, Context-Lean Engineering
					p.pillar-desc Stop pasting entire documentation trees into prompts or debugging hallucinated props. Katlux ships modular MCP servers and compact skill indexes designed for coding assistants from day one.
					ul.features-list
						li On-demand polymorphic lookups via #[code katlux_query] and #[code katlux_inspect_project]
						li Pre-delivery template, token, and contract linting via #[code katlux_validate_code]
						li Automated IDE wiring and modular #[code .agents/skills/] via #[code katlux-ai-init]
						li Predictable component and provider contracts that help generate working code faster
					template(#footer)
						KGrid(justify="end")
							KButton(type="primary" href="/mcp" size="medium") Explore MCP Tooling

				KPanel.pillar-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.icon-presets 🎨
							h3.pillar-title Stacked Runtime Presets &amp; White-Labeling
					p.pillar-desc Eliminate the tradeoff between fighting rigid component styles and rebuilding every control from unstyled primitives. Decouple tokens and markup through zero-copy preset cascades.
					ul.features-list
						li Priority preset stacks (e.g. #[code ['brand', 'dark', 'modern']] falling back to #[code default])
						li Scoped #[code [data-preset~="&lt;name&gt;"]] CSS custom properties with zero #[code !important] wars
						li Selective full-template overrides validated against 38 preset contracts
						li Dynamic per-tenant runtime switching via config or SSR cookies without hydration flash
					template(#footer)
						KGrid(justify="end")
							KButton(type="primary" href="/presetting" size="medium") Explore Presetting

				KPanel.pillar-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.icon-providers 🔄
							h3.pillar-title Unified ADataProvider &amp; 7-Tier Caching
					p.pillar-desc Bind tables, trees, comboboxes, Gantt timelines, data iterators, and charts to a single reactive contract—moving from local memory to remote APIs without touching UI templates.
					ul.features-list
						li Flat and hierarchical providers for in-memory, batch-streamed, and server-offloaded data
						li 7 cache persistence tiers: Memory, BrowserSession, LocalStorage, IndexedDB, Cookie, ServerSession, and Application
						li Built-in SSR request isolation, in-flight deduplication, and tag-based mutation invalidation
						li Viewport virtualization (#[code useVirtualDataset]) and persistent offline mutation queues (#[code RequestQueue])
					template(#footer)
						KGrid(justify="end")
							KButton(type="success" href="/providers" size="medium") Explore Providers

				KPanel.pillar-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.icon-encryption 🔐
							h3.pillar-title Native Zero-Dependency E2EE &amp; Search
					p.pillar-desc Protect sensitive datasets in transit and in browser memory using native Web Crypto and #[code node:crypto] primitives—with zero external cryptographic packages or WASM bundles.
					ul.features-list
						li Binary-interoperable AES-GCM-256, forward-secure ECDH + HKDF, RSA-OAEP-4096, and Web Streams AEAD
						li Non-extractable key management (#[code CKeyManager]), TOFU key pinning, and cursor-resumable key rotation
						li Searchable ciphertext via #[code CSearchIndex] (HMAC-SHA256 blind indexes, trigrams, and range buckets)
						li Zero-bulk plaintext in memory with automatic viewport-scoped decrypted row eviction
					template(#footer)
						KGrid(justify="end")
							KButton(type="warning" href="/providers/request/encryption" size="medium") Explore Encryption

				KPanel.pillar-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.icon-dx ⚡
							h3.pillar-title Cohesive Zero-Boilerplate DX &amp; Blocks
					p.pillar-desc Ship production interfaces quickly with auto-imported components, schema-validated forms, built-in accessibility, internationalization, and composable domain blocks under Apache-2.0.
					ul.features-list
						li Auto-imported #[code K*] components, #[code C*] providers, #[code E*] enums, and #[code use*] composables
						li Schema-based form validation (#[code useKatluxForm]) supporting Standard Schema and Zod
						li WAI-ARIA keyboard navigation, focus management, and 23+ built-in locale fallbacks (#[code useKatluxI18n])
						li Pre-composed chart and e-commerce layout blocks wired directly to #[code ADataProvider]
					template(#footer)
						KGrid(justify="end")
							KButton(type="info" href="/blocks" size="medium") Explore Blocks

		//- Side-by-Side Manual Glue Code vs With Katlux
		section.comparison-code-section
			h2.section-heading Manual Glue Code vs. With Katlux
			p.section-subheading Compare assembling fragmented libraries by hand against Katlux's unified architecture.

			KPanel.comparison-panel(:noGap="false")
				KTabs(v-model="activeComparisonTab")
					KTabItem(title="Data, Caching & Encryption" value="data")
						.code-compare-grid
							.code-column
								.code-column-header
									span.column-badge.badge-manual Manual Glue Code (DIY Stack)
									h3.code-column-title Fragmented Fetch, Cache &amp; Crypto Wiring
								p.code-column-desc Separate state hooks, manual request deduplication, hand-rolled IndexedDB wrappers, and ad-hoc decryption loops repeated across every table and view.
								CodeBlock(lang="typescript")
									pre(v-pre).
										// Repeated boilerplate across tables, trees, and pickers
										const rows = ref&lt;Order[]&gt;([])
										const page = ref(1)
										const inflight = new Map&lt;string, Promise&lt;Order[]&gt;&gt;()

										async function loadOrders() {
										  const cacheKey = `orders:${page.value}:${search.value}`
										  const cached = await readFromIndexedDb(cacheKey)
										  if (cached &amp;&amp; !isExpired(cached)) {
										    rows.value = await decryptAllRows(cached.items)
										    return
										  }
										  if (!inflight.has(cacheKey)) {
										    inflight.set(cacheKey, fetchOrdersApi(page.value, search.value))
										  }
										  const response = await inflight.get(cacheKey)!
										  await writeToIndexedDb(cacheKey, response)
										  rows.value = await decryptAllRows(response)
										  // Still needs: SSR isolation, tag invalidation,
										  // offline queue, virtual eviction, and blind-index search
										}

							.code-column
								.code-column-header
									span.column-badge.badge-katlux With Katlux
									h3.code-column-title Declarative Provider Bound Directly to UI
								p.code-column-desc Pagination, filtering, IndexedDB caching, deduplication, blind-index search, and viewport-scoped decryption live inside one reusable provider contract.
								CodeBlock(lang="vue")
									pre(v-pre).
										&lt;script setup lang="ts"&gt;
										const ordersProvider = new CAPIFlatServerDataProvider({
										  apiUrl: '/api/orders',
										  pageSize: 20,
										  cacheStrategy: ECacheStrategy.IndexedDB,
										  cacheLifetime: 300_000,
										  encryption: {
										    enabled: true,
										    key: tenantDek,
										    hmacKey: tenantBlindIndexKey,
										    searchIndex: true
										  }
										})
										&lt;/script&gt;

										&lt;template lang="pug"&gt;
										KDatatable(
										  :dataProvider="ordersProvider"
										  :column-headers="{ id: 'ID', customer: 'Customer', total: 'Total' }"
										)
										&lt;/template&gt;

					KTabItem(title="Multi-Tenant Presets & Overrides" value="theming")
						.code-compare-grid
							.code-column
								.code-column-header
									span.column-badge.badge-manual Manual Glue Code (DIY Stack)
									h3.code-column-title Brittle Overrides &amp; Forked Components
								p.code-column-desc Overriding third-party component internals with deep selectors, specificity escalations, or copied component forks that break on every upgrade.
								CodeBlock(lang="scss")
									pre(v-pre).
										// Specificity battles and fragile deep selectors
										.tenant-acme {
										  :deep(.vendor-btn-primary) {
										    background: var(--tenant-brand-accent) !important;
										    border-radius: 10px !important;
										  }
										  :deep(.vendor-table-header th) {
										    font-weight: 700 !important;
										  }
										}
										// Plus custom client-only class toggles that flash during SSR

							.code-column
								.code-column-header
									span.column-badge.badge-katlux With Katlux
									h3.code-column-title Zero-Copy Priority Preset Cascade
								p.code-column-desc Compose brand tokens and selective component template overrides in a priority stack with automatic SSR resolution and clean cascade fallback.
								CodeBlock(lang="typescript")
									pre(v-pre).
										// app.config.ts — leftmost preset has highest priority
										export default defineAppConfig({
										  katluxToolkit: {
										    activePreset: ['acme-brand', 'dark', 'modern']
										  }
										})

										// Runtime per-tenant switching (SSR-safe via cookie)
										const appConfig = useAppConfig()
										appConfig.katluxToolkit.activePreset = ['acme-brand', 'dark', 'modern']
										useCookie('katlux-active-preset').value = JSON.stringify([
										  'acme-brand',
										  'dark',
										  'modern'
										])

		//- Architectural Capability Matrix
		section.matrix-section
			h2.section-heading Architectural Comparison
			p.section-subheading How a unified Katlux architecture compares with assembling a stitched do-it-yourself web stack.

			KPanel.matrix-panel(:noGap="false")
				.capability-table-wrap
					table.capability-table
						thead
							tr
								th Capability
								th Stitched DIY Web Stack
								th Unified Katlux Stack
						tbody
							tr
								td.capability-name UI &amp; Data Layer Integration
								td Separate component props, table hooks, tree adapters, and custom pagination/filter glue per screen.
								td One #[code ADataProvider] contract shared across #[code KDatatable], #[code KTree], #[code KCombobox], #[code KGantt], #[code KDataIterator], and chart blocks.
							tr
								td.capability-name Multi-Tenant &amp; Runtime Theming
								td Either rigid styled components requiring deep CSS overrides or headless primitives requiring full stylesheet authoring.
								td Zero-copy stacked presets combining scoped CSS custom properties with optional contract-validated DOM template overrides.
							tr
								td.capability-name Caching, SSR &amp; Offline Sync
								td Ad-hoc client caches, manual request deduplication, SSR state leaks, and custom offline retry queues.
								td 7 pluggable cache tiers (#[code ECacheStrategy]), SSR context isolation, automatic deduplication, tag invalidation, and persistent #[code RequestQueue].
							tr
								td.capability-name End-to-End &amp; Searchable Encryption
								td Third-party crypto bundles, plaintext arrays held in memory, and no built-in encrypted search or viewport eviction.
								td Zero-dependency native Web Crypto &amp; #[code node:crypto] AEAD/ECDH/RSA/Streams, #[code CSearchIndex] blind/trigram search, and viewport-scoped eviction.
							tr
								td.capability-name AI Coding Assistant Workflow
								td Unstructured prompt instructions, broad file reads, and manual correction of hallucinated props or styles.
								td Built-in MCP introspection (#[code katlux_query], #[code katlux_inspect_project]), template validation (#[code katlux_validate_code]), scaffolding, and modular skills.
							tr
								td.capability-name Accessibility, i18n &amp; Domain Blocks
								td Hand-wired ARIA attributes, inconsistent translation hooks, and assembling charts or commerce views from scratch.
								td Built-in WAI-ARIA keyboard/focus support, 23+ locale fallbacks (#[code useKatluxI18n]), and ready-to-use chart and e-commerce blocks.

		//- Target Use-Case Cards
		section.use-cases-section
			h2.section-heading When Katlux Shines Most
			p.section-subheading Teams get the highest leverage from Katlux when building complex, long-lived web applications.

			.use-cases-grid
				KPanel.use-case-card(:noGap="false")
					template(#header)
						h3.use-case-title Multi-Tenant &amp; White-Label SaaS
					p.use-case-desc Deliver distinct customer themes, dark/light combinations, or brand-specific component markup from one codebase using runtime preset stacking and SSR cookies.
					template(#footer)
						NuxtLink.use-case-link(to="/presetting") See Preset Architecture →

				KPanel.use-case-card(:noGap="false")
					template(#header)
						h3.use-case-title Data-Intensive Web Dashboards &amp; Grids
					p.use-case-desc Drive paginated tables, hierarchical trees, Gantt schedules, and interactive charts through unified providers with multi-tier caching, batch streaming, and viewport virtualization.
					template(#footer)
						.use-case-links
							NuxtLink.use-case-link(to="/providers") Explore DataProviders →
							NuxtLink.use-case-link(to="/blocks") Browse Blocks →

				KPanel.use-case-card(:noGap="false")
					template(#header)
						h3.use-case-title Privacy-First &amp; Regulated Zero-Trust Apps
					p.use-case-desc Keep sensitive records encrypted in transit and at rest in browser memory while still supporting exact, substring, and bucketed range queries with automatic off-screen eviction.
					template(#footer)
						NuxtLink.use-case-link(to="/providers/request/encryption") Read Encryption Guide →

				KPanel.use-case-card(:noGap="false")
					template(#header)
						h3.use-case-title AI-Accelerated Web Engineering Teams
					p.use-case-desc Equip coding assistants with structured MCP introspection, self-correcting validation, and predictable APIs so teams spend less time fixing generated glue code.
					template(#footer)
						NuxtLink.use-case-link(to="/mcp") Configure MCP Tooling →

		//- Next Steps CTA
		section.cta-section
			KPanel.cta-panel(:noGap="false")
				.cta-content
					h2.cta-title Ready to Build with Katlux?
					p.cta-desc Follow the guided walkthrough to wire your first components, presets, and data providers in minutes.
					KGrid(gap="1rem" justify="center" align="center" wrap="wrap")
						KButton(type="primary" href="/home/getting-started" size="large") Start the Walkthrough
						KButton(type="light" href="/components" size="large") Browse Components
						KButton(type="light" href="/mcp" size="large") Set Up AI &amp; MCP
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const activeComparisonTab = ref<string>('data')
</script>

<style lang="scss" scoped>
.page-why-katlux {
	padding-bottom: var(--gap-xl);
	max-width: 1200px;
	width: 100%;
	margin: 0 auto;
	box-sizing: border-box;
	overflow-x: hidden;
	min-width: 0;

	.hero-banner {
		text-align: center;
		padding: var(--gap-xl) var(--gap-lg);
		background-color: var(--panel-bg-default);
		border-radius: var(--border-radius-lg);
		margin-bottom: var(--gap-xl);
		border: 1px solid var(--border-color-light);
		box-shadow: var(--shadow-sm);

		.hero-badge {
			display: inline-flex;
			align-items: center;
			gap: var(--gap-sm);
			padding: var(--gap-sm) var(--gap-md);
			background-color: var(--background-color);
			border: 1px solid var(--border-color-light);
			border-radius: var(--border-radius-full);
			margin-bottom: var(--gap-lg);
			box-shadow: var(--shadow-sm);

			.badge-icon {
				height: 16px;
				width: 16px;
			}

			.hero-badge-text {
				font-size: var(--font-size-xs);
				font-weight: var(--font-weight-semibold);
				letter-spacing: 0.04em;
				color: var(--font-color-primary);
				text-transform: uppercase;
			}
		}

		.hero-title {
			font-size: 2.5rem;
			font-weight: var(--font-weight-bold);
			color: var(--font-color-heading);
			margin: 0 0 var(--gap-md) 0;
		}

		.hero-subtitle {
			font-size: var(--font-size-lg);
			line-height: 1.65;
			color: var(--font-color-secondary);
			max-width: 820px;
			margin: 0 auto var(--gap-lg) auto;

			strong {
				color: var(--primary-500);
			}
		}

		@media (max-width: 768px) {
			padding: var(--gap-lg) var(--gap-md);

			.hero-title {
				font-size: 1.9rem;
			}

			.hero-subtitle {
				font-size: var(--font-size-md);
			}
		}
	}

	.section-heading {
		font-size: 1.85rem;
		font-weight: var(--font-weight-bold);
		color: var(--font-color-heading);
		margin: 0 0 var(--gap-sm) 0;
		text-align: center;

		@media (max-width: 768px) {
			font-size: 1.4rem;
		}
	}

	.section-subheading {
		font-size: var(--font-size-md);
		line-height: 1.6;
		color: var(--font-color-secondary);
		margin: 0 auto var(--gap-lg) auto;
		text-align: center;
		max-width: 700px;
	}

	.pillars-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
		gap: var(--gap-lg);
		width: 100%;
		min-width: 0;
		box-sizing: border-box;

		> * {
			min-width: 0;
			overflow: hidden;
		}

		@media (max-width: 768px) {
			grid-template-columns: 1fr;
			gap: var(--gap-md);
		}
	}

	.pillar-card {
		display: flex;
		flex-direction: column;
		height: 100%;
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
		border: 1px solid var(--border-color-light);
		border-radius: var(--border-radius-lg);
		background-color: var(--background-color);
		transition: transform var(--transition-bounce), box-shadow var(--transition-normal), border-color var(--transition-normal);

		&:hover {
			transform: translateY(-4px);
			box-shadow: var(--shadow-lg);
			border-color: var(--primary-300);
		}

		.pillar-header {
			display: flex;
			align-items: center;
			gap: var(--gap-md);
		}

		.pillar-icon {
			font-size: 1.5rem;
			width: 44px;
			height: 44px;
			flex-shrink: 0;
			display: flex;
			align-items: center;
			justify-content: center;
			border-radius: var(--border-radius-md);

			&.icon-ai {
				background-color: var(--info-color-light);
				color: var(--info-color);
			}

			&.icon-presets {
				background-color: var(--primary-100);
				color: var(--primary-700);
			}

			&.icon-providers {
				background-color: var(--success-color-light);
				color: var(--success-color);
			}

			&.icon-encryption {
				background-color: var(--warning-color-light);
				color: var(--warning-color);
			}

			&.icon-dx {
				background-color: var(--accent-100);
				color: var(--accent-700);
			}
		}

		.pillar-title {
			margin: 0;
			font-size: var(--font-size-lg);
			font-weight: var(--font-weight-bold);
			color: var(--font-color-heading);
		}

		.pillar-desc {
			font-size: var(--font-size-sm);
			line-height: 1.65;
			color: var(--font-color-primary);
			margin: 0 0 var(--gap-md) 0;
		}

		.features-list {
			list-style-type: none;
			padding: 0;
			margin: 0 0 var(--gap-md) 0;
			flex: 1;

			li {
				position: relative;
				padding-left: var(--gap-lg);
				margin-bottom: var(--gap-sm);
				font-size: var(--font-size-sm);
				line-height: 1.55;
				color: var(--font-color-secondary);

				&::before {
					content: "✓";
					position: absolute;
					left: 0;
					color: var(--success-color);
					font-weight: var(--font-weight-bold);
				}
			}
		}
	}

	.comparison-panel,
	.matrix-panel,
	.cta-panel {
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
		border: 1px solid var(--border-color-light);
		border-radius: var(--border-radius-lg);
		background-color: var(--background-color);
	}

	.code-compare-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--gap-lg);
		padding-top: var(--gap-md);

		@media (max-width: 960px) {
			grid-template-columns: 1fr;
		}
	}

	.code-column {
		display: flex;
		flex-direction: column;
		min-width: 0;
		padding: var(--gap-md);
		border-radius: var(--border-radius-md);
		background-color: var(--background-color-light);
		border: 1px solid var(--border-color-light);

		.code-column-header {
			display: flex;
			flex-direction: column;
			align-items: flex-start;
			gap: var(--gap-sm);
			margin-bottom: var(--gap-sm);
		}

		.column-badge {
			display: inline-block;
			padding: 2px var(--gap-sm);
			border-radius: var(--border-radius-full);
			font-size: var(--font-size-xs);
			font-weight: var(--font-weight-semibold);
			text-transform: uppercase;
			letter-spacing: 0.03em;

			&.badge-manual {
				background-color: var(--warning-color-light);
				color: var(--warning-color);
			}

			&.badge-katlux {
				background-color: var(--success-color-light);
				color: var(--success-color);
			}
		}

		.code-column-title {
			margin: 0;
			font-size: var(--font-size-md);
			font-weight: var(--font-weight-bold);
			color: var(--font-color-heading);
		}

		.code-column-desc {
			margin: 0 0 var(--gap-md) 0;
			font-size: var(--font-size-sm);
			line-height: 1.55;
			color: var(--font-color-secondary);
		}
	}

	.capability-table-wrap {
		width: 100%;
		overflow-x: auto;
	}

	.capability-table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--font-size-sm);
		text-align: left;

		th,
		td {
			padding: var(--gap-md);
			border-bottom: 1px solid var(--table-border-color);
			vertical-align: top;
			line-height: 1.55;
		}

		thead th {
			background-color: var(--table-header-bg);
			color: var(--table-header-color);
			font-weight: var(--font-weight-semibold);
			white-space: nowrap;
		}

		tbody td {
			color: var(--font-color-primary);
		}

		.capability-name {
			font-weight: var(--font-weight-semibold);
			color: var(--font-color-heading);
			white-space: nowrap;
		}
	}

	.use-cases-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
		gap: var(--gap-lg);
		width: 100%;
		min-width: 0;

		> * {
			min-width: 0;
		}
	}

	.use-case-card {
		display: flex;
		flex-direction: column;
		height: 100%;
		border: 1px solid var(--border-color-light);
		border-radius: var(--border-radius-lg);
		background-color: var(--background-color);

		.use-case-title {
			margin: 0;
			font-size: var(--font-size-md);
			font-weight: var(--font-weight-bold);
			color: var(--font-color-heading);
		}

		.use-case-desc {
			margin: 0;
			font-size: var(--font-size-sm);
			line-height: 1.6;
			color: var(--font-color-secondary);
		}

		.use-case-links {
			display: flex;
			flex-wrap: wrap;
			gap: var(--gap-md);
		}

		.use-case-link {
			color: var(--primary-500);
			font-size: var(--font-size-sm);
			font-weight: var(--font-weight-semibold);
			text-decoration: none;

			&:hover {
				text-decoration: underline;
				color: var(--primary-700);
			}
		}
	}

	.cta-content {
		text-align: center;
		padding: var(--gap-lg) var(--gap-md);

		.cta-title {
			margin: 0 0 var(--gap-sm) 0;
			font-size: var(--font-size-xl);
			font-weight: var(--font-weight-bold);
			color: var(--font-color-heading);
		}

		.cta-desc {
			margin: 0 auto var(--gap-lg) auto;
			max-width: 600px;
			font-size: var(--font-size-md);
			line-height: 1.6;
			color: var(--font-color-secondary);
		}
	}
}
</style>
