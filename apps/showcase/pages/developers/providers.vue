<template lang="pug">
.page-developers-providers
	.header-section
		h1 Katlux Providers Development
		p.lead Isomorphic Data, Cache, and Request Providers for state management, client/server side caching, and API data fetching.

	.github-banner
		.banner-item
			strong Repository:
			a(href="https://github.com/katlux-ui/KatluxShowcase" target="_blank" rel="noopener") https://github.com/katlux-ui/KatluxShowcase
		.banner-item
			strong Monorepo Path:
			code packages/katlux-providers
		.banner-item
			strong Package Name:
			code @katlux/providers

	KTabs
		KTabItem(title="Setup & Build" :isOpen="true")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) 1. Clone Monorepo
					p Clone the KatluxShowcase monorepo repository:
					CodeBlock(lang="bash")
						pre.
							git clone https://github.com/katlux-ui/KatluxShowcase.git
							cd KatluxShowcase

				KPanel
					template(#header) 2. Install & Build
					p Install workspace dependencies and build the provider package:
					CodeBlock(lang="bash")
						pre.
							npm install
							cd packages/katlux-providers
							npm run build

		KTabItem(title="Provider Architecture")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Provider Categories
					ul.guideline-list
						li #[strong Data Providers:] #[code CFlatClientDataProvider], #[code CFlatServerSideDataProvider], #[code CTreeClientDataProvider], #[code CTreeServerSideDataProvider] - handle client and server side filtering, sorting, pagination, and data structures.
						li #[strong Cache Providers:] Isomorphic caching mechanisms including Cookie, IndexedDB, Memory, LocalStorage, Application Cache, and Session Cache strategies.
						li #[strong Request Providers:] Encapsulated API fetchers with automatic retry logic, caching strategies (#[code ECacheStrategy]), and error handling.

				KPanel
					template(#header) Package Structure
					CodeBlock(lang="text")
						pre.
							packages/katlux-providers/
							├── src/
							│   ├── data/           # Flat & Tree DataProvider classes
							│   ├── cache/          # Client & Server Cache implementations
							│   ├── request/        # RequestProvider & strategy wrappers
							│   ├── types/          # Interfaces, enums & type definitions
							│   └── index.ts        # Package export barrel
							├── package.json
							└── tsconfig.json

		KTabItem(title="Creating Custom Providers")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Implementing Custom Data Providers
					p Extend the base data provider class #[code CBaseDataProvider] to implement custom backends:
					CodeBlock(lang="typescript")
						pre.
							import { CBaseDataProvider } from '@katlux/providers'

							export class CustomBackendDataProvider extends CBaseDataProvider {
								async fetchData(options) {
									// Implement custom API fetching & mapping
								}
							}
</template>

<script lang="ts" setup>
// Katlux Providers Developer Guide
</script>

<style lang="scss" scoped>
.page-developers-providers {
	padding-bottom: var(--gap-lg, 2rem);

	.header-section {
		margin-bottom: 1.5rem;

		h1 {
			font-size: 2.2rem;
			font-weight: 700;
			margin-bottom: 0.5rem;
			color: var(--font-color-heading, #111827);
		}

		.lead {
			font-size: 1.1rem;
			color: var(--font-color-secondary, #4b5563);
			line-height: 1.6;
		}
	}

	.github-banner {
		background-color: var(--info-color-light, #eff6ff);
		border: 1px solid var(--border-color-medium, #dbeafe);
		border-left: 4px solid var(--info-color, #3b82f6);
		padding: 1.25rem 1.5rem;
		border-radius: var(--border-radius-md, 8px);
		display: flex;
		flex-wrap: wrap;
		gap: 1.5rem;
		align-items: center;
		margin-bottom: 1.5rem;

		.banner-item {
			font-size: 0.95rem;

			strong {
				margin-right: 0.5rem;
				color: var(--font-color-heading, #1e293b);
			}

			a {
				color: var(--color-primary-600, #2563eb);
				text-decoration: none;
				font-weight: 500;

				&:hover {
					text-decoration: underline;
				}
			}

			code {
				background-color: #ffffff;
				padding: 0.2rem 0.5rem;
				border-radius: 4px;
				font-family: var(--font-family-mono, monospace);
				color: #1e40af;
			}
		}
	}

	.guideline-list {
		margin-left: 1.25rem;
		line-height: 1.7;

		li {
			margin-bottom: 0.5rem;
		}

		code {
			background-color: var(--background-color-medium, #f3f4f6);
			padding: 0.2rem 0.4rem;
			border-radius: 4px;
			font-family: var(--font-family-mono, monospace);
			font-size: 0.9em;
		}
	}
}
</style>
