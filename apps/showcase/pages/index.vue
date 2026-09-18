<template lang="pug">
.page-home-introduction
	.hero-banner
		h1.hero-title Katlux
		p.hero-subtitle A robust, environment-agnostic ecosystem for Nuxt 3. Accelerate your enterprise Vue workflows using declarative component presetting, standard data providers, and production-ready blocks.
		KGrid(gap="1.5rem" justify="center" align="center")
			KButton(type="primary" href="/home/install" size="large") Install
			KButton(type="light" href="/home/getting-started" size="large") Getting Started

	KGrid(direction="column" gap="2.5rem")
		//- Core Pillars Section
		section.pillars-section
			h2.section-heading The Three Core Pillars
			p.section-subheading Katlux decouples visual styling, data handling, and page building into three distinct layers.

			.pillars-grid
				//- Pillar 1: Presetting
				KPanel.pillar-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.theme-bg-presetting 🎨
							h3.pillar-title Component Presets
					p.pillar-desc Presetting separates the visual design layer of a component from its markup and controller code. Define global styles, custom template overrides, and design tokens to restyle components at runtime.
					ul.features-list
						li CSS Custom Properties (Design Tokens)
						li Multi-theme presets (e.g. Modern vs Default)
						li Dynamic template resolution
					template(#footer)
						KGrid(justify="end")
							KButton(type="primary" href="/presetting" size="medium") Explore Presets

				//- Pillar 2: Providers
				KPanel.pillar-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.theme-bg-providers 🔄
							h3.pillar-title Data & Cache Providers
					p.pillar-desc Providers manage network operations, server-side pagination, querying, filtering, and cross-tab/indexedDB state. Hook standard client or server data providers into components.
					ul.features-list
						li Flat & Tree API DataProviders
						li Caching with 6 customizable strategies
						li Automated query generation & deduplication
					template(#footer)
						KGrid(justify="end")
							KButton(type="success" href="/providers" size="medium") Explore Providers

				//- Pillar 3: Blocks
				KPanel.pillar-card(:noGap="false")
					template(#header)
						.pillar-header
							.pillar-icon.theme-bg-blocks 🧱
							h3.pillar-title Layout Blocks
					p.pillar-desc Blocks are ready-made, pre-composed sections engineered for common business routines. Copy-paste pre-built charts or e-commerce lists to build functional layouts in seconds.
					ul.features-list
						li Interactive Chart blocks
						li E-Commerce Product list compositions
						li Scalable & responsive dashboard components
					template(#footer)
						KGrid(justify="end")
							KButton(type="info" href="/blocks" size="medium") Explore Blocks

		//- Architecture Details
		section.architecture-section
			KPanel(title="Architecture Overview" :noGap="false")
				template(#header)
					.section-header-wrap
						h2.inner-panel-title Ecosystem Architecture
						p.inner-panel-sub How Presets, Providers, and Blocks fit together in a Katlux app.
				KAccordion(:multiOpen="false")
					KAccordionItem(title="🎨 How Component Presetting Works" :isOpen="true")
						p Katlux components look for the active preset specified in #[code app.config.ts] or injected at runtime. Styling is driven by dynamic CSS Custom Properties (Design Tokens) structured as HSL values. This allows developers to adjust global colors, borders, typography, and component sizes without touching CSS files.
						CodeBlock(lang="typescript")
							pre(v-pre).
								// app.config.ts
								export default defineAppConfig({
									katluxToolkit: {
										presetList: [
											{ name: 'Default', value: 'default' },
											{ name: 'Modern', value: 'modern' }
										],
										activePreset: 'modern'
									}
								})
						p Under the hood, presets define variables mapped to root styles:
						CodeBlock(lang="scss")
							pre(v-pre).
								:root {
									--color-primary: hsl(var(--primary-h), var(--primary-s), var(--primary-l));
									--border-radius-md: var(--radius-base, 8px);
								}

					KAccordionItem(title="🏢 Multi-Tenant & White-Labeling Strategy")
						p Katlux's presetting is ideal for multi-tenant SaaS. A preset can swap not just CSS rules, but the #[strong entire template markup] dynamically. You can change presets programmatically by setting the #[code katlux-active-preset] cookie or mutating the active preset in #[code useAppConfig()].
						CodeBlock(lang="typescript")
							pre(v-pre).
								// Switching preset dynamically for a specific tenant
								import { useAppConfig } from '#imports'
								
								function switchTenantPreset(presetName: string) {
									const appConfig = useAppConfig()
									appConfig.katluxToolkit.activePreset = presetName
									
									// Persist via cookie so it loads before hydration
									const cookie = useCookie('katlux-active-preset')
									cookie.value = presetName
								}

					KAccordionItem(title="🔄 How Data Providers Bind & Cache")
						p Katlux uses the #[code ADataProvider] abstraction to manage data logic. Any data-consuming component (like a tree, combobox, or table) is bound to a provider, making it backend-agnostic. Providers automatically handle:
						ul.provider-features
							li #[strong Filtering & Sorting]: Real-time search debouncing and multiple sort directions.
							li #[strong Isomorphic Pagination]: Synchronizes current page parameters with URL search params.
							li #[strong 6 Caching Strategies]: Application, Session, Memory, LocalStorage, IndexedDB, and Cookie.
						CodeBlock(lang="typescript")
							pre(v-pre).
								import { CFlatClientDataProvider, ECacheStrategy } from '@katlux/providers'
								
								const userListProvider = new CFlatClientDataProvider({
									items: [],
									cacheStrategy: ECacheStrategy.IndexedDB, // Persists query results locally
									cacheLifetime: 300000,                 // 5 minutes cache lifetime
									urlPageParam: 'page'                   // Syncs ?page=X to browser history
								})

					KAccordionItem(title="🧱 Building with Blocks")
						p Blocks assemble data providers, layout elements (#[code KGrid], #[code KPanel]), and controls to deliver full features. For example, a dashboard block might initialize multiple providers for sales and user metrics, then bind them to layout panels and charts.
						CodeBlock(lang="vue")
							pre(v-pre).
								&lt;template lang="pug"&gt;
								KGrid(columns=2 gap="lg")
									KPanel(title="Monthly revenue")
										KLineChart(:dataProvider="revenueProvider")
									KPanel(title="Top Products")
										KEcommerceProductList(:dataProvider="productsProvider")
								&lt;/template&gt;
</template>

<script lang="ts" setup>
// Introduction page for Katlux Showcase
</script>

<style lang="scss" scoped>
.page-home-introduction {
	padding-bottom: var(--gap-xl, 3rem);
	max-width: 1200px;
	width: 100%;
	margin: 0 auto;
	box-sizing: border-box;
	overflow-x: hidden;
	min-width: 0;

	.hero-banner {
		text-align: center;
		padding: 4rem 2rem;
		background-color: var(--panel-bg-default);
		border-radius: var(--border-radius-lg, 16px);
		margin-bottom: 3.5rem;
		border: 1px solid var(--border-color-light);
		box-shadow: var(--shadow-sm);

		.hero-title {
			font-size: 3.2rem;
			font-weight: 800;
			color: var(--primary-500);
			margin-bottom: 1rem;
			letter-spacing: -0.025em;
		}

		.hero-subtitle {
			font-size: 1.25rem;
			line-height: 1.6;
			color: var(--font-color-secondary, #4b5563);
			max-width: 800px;
			margin: 0 auto 2.5rem auto;
		}

		@media (max-width: 768px) {
			padding: 2rem 1rem;
			margin-bottom: 2rem;

			.hero-title {
				font-size: 2rem;
			}

			.hero-subtitle {
				font-size: 1rem;
				margin-bottom: 1.5rem;
			}
		}
	}

	.section-heading {
		font-size: 2rem;
		font-weight: 700;
		color: var(--font-color-heading, #111827);
		margin-bottom: 0.5rem;
		text-align: center;

		@media (max-width: 768px) {
			font-size: 1.4rem;
		}
	}

	.section-subheading {
		font-size: 1.05rem;
		color: var(--font-color-secondary, #6b7280);
		margin-bottom: 2.5rem;
		text-align: center;
		max-width: 600px;
		margin-left: auto;
		margin-right: auto;

		@media (max-width: 768px) {
			font-size: 0.95rem;
			margin-bottom: 1.5rem;
		}
	}

	.pillars-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: 2rem;
		width: 100%;
		box-sizing: border-box;
		min-width: 0;

		> * {
			min-width: 0; // prevent grid cell overflow
			overflow: hidden;
		}

		@media (max-width: 768px) {
			grid-template-columns: 1fr;
			gap: 1.25rem;
		}
	}

	.pillar-card {
		display: flex;
		flex-direction: column;
		height: 100%;
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
		transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
		border: 1px solid var(--border-color-light, #e5e7eb);
		border-radius: var(--border-radius-lg, 16px);
		background-color: var(--background-color, #fff);

		&:hover {
			transform: translateY(-5px);
			box-shadow: var(--shadow-xl, 0 20px 25px -5px rgba(0, 0, 0, 0.1));
			border-color: var(--primary-300, #c4b5fd);
		}

		.pillar-header {
			display: flex;
			align-items: center;
			gap: 1rem;
		}

		.pillar-icon {
			font-size: 1.75rem;
			width: 48px;
			height: 48px;
			display: flex;
			align-items: center;
			justify-content: center;
			border-radius: 12px;

			&.theme-bg-presetting {
				background-color: #f3e8ff;
				color: #9333ea;
			}
			&.theme-bg-providers {
				background-color: #dcfce7;
				color: #16a34a;
			}
			&.theme-bg-blocks {
				background-color: #e0f2fe;
				color: #0284c7;
			}
		}

		.pillar-title {
			margin: 0;
			font-size: 1.35rem;
			font-weight: 700;
			color: var(--font-color-heading, #111827);
		}

		.pillar-desc {
			font-size: 0.95rem;
			line-height: 1.6;
			color: var(--font-color-primary, #374151);
			margin-bottom: 1.25rem;
			flex: 1;
		}

		.features-list {
			list-style-type: none;
			padding: 0;
			margin: 0 0 1.5rem 0;

			li {
				position: relative;
				padding-left: 1.5rem;
				margin-bottom: 0.5rem;
				font-size: 0.9rem;
				color: var(--font-color-secondary, #4b5563);

				&::before {
					content: "✓";
					position: absolute;
					left: 0;
					color: var(--success-color, #10b981);
					font-weight: bold;
				}
			}
		}
	}

	.architecture-section {
		margin-top: 4rem;
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
		overflow: hidden;

		.section-header-wrap {
			margin-bottom: 0.5rem;

			.inner-panel-title {
				margin: 0 0 0.25rem 0;
				font-size: 1.5rem;
				font-weight: 700;
				color: var(--font-color-heading, #111827);
			}

			.inner-panel-sub {
				margin: 0;
				font-size: 0.95rem;
				color: var(--font-color-secondary, #6b7280);
			}
		}

		p {
			line-height: 1.6;
			color: var(--font-color-primary, #374151);
			margin-bottom: 1.5rem;
		}

		.provider-features {
			margin-bottom: 1rem;
			padding-left: 1.5rem;
		}
	}
}
</style>
