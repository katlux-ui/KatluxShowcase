<template lang="pug">
.page-developers-providers
	.header-section
		h1 Katlux Providers Development
		p.lead Isomorphic Data, Cache, and Request Providers for state management, client/server side caching, and API data fetching.

	.package-banner
		.banner-item
			strong Package:
			code @katlux/providers
		.banner-item
			strong Target Path:
			code packages/katlux-providers
		.banner-item
			strong Type:
			span TypeScript Library

	KTabs
		KTabItem(title="Provider Architecture" :isOpen="true")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Provider Categories
					ul.guideline-list
						li #[strong Data Providers:] #[code CFlatClientDataProvider], #[code CFlatServerSideDataProvider], #[code CTreeClientDataProvider], #[code CTreeServerSideDataProvider] - handle client and server side filtering, sorting, pagination, and data structures.
						li #[strong Cache Providers:] Isomorphic caching mechanisms including Cookie, IndexedDB, Memory, LocalStorage, Application Cache, and Session Cache strategies.
						li #[strong Request Providers:] Encapsulated API fetchers with automatic retry logic, caching strategies (#[code ECacheStrategy]), and error handling.
					.info-banner
						p For full monorepo environment setup and local dev commands, visit the #[NuxtLink(to="/developers/showcase") Katlux Showcase Development] guide.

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

		KTabItem(title="Build & Custom Implementation")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Build Commands
					p Build the provider package output:
					CodeBlock(lang="bash")
						pre.
							# Run inside packages/katlux-providers:
							npm run build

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

	.package-banner {
		background-color: var(--background-color-medium, #f8fafc);
		border: 1px solid var(--border-color-medium, #e2e8f0);
		border-left: 4px solid var(--color-primary-500, #3b82f6);
		padding: 1rem 1.25rem;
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

			:not(pre) > code {
				background-color: var(--neutral-200);
				color: var(--font-color-primary);
				padding: 0.2rem 0.5rem;
				border-radius: 4px;
				font-family: var(--font-family-mono, monospace);
			}
		}
	}

	.info-banner {
		background-color: var(--info-color-light, #eff6ff);
		border-left: 4px solid var(--info-color, #3b82f6);
		padding: 1rem 1.25rem;
		border-radius: var(--border-radius-md, 8px);
		margin-top: 1rem;
		font-size: 0.95rem;

		a {
			color: var(--color-primary-600, #2563eb);
			font-weight: 600;
			text-decoration: none;

			&:hover {
				text-decoration: underline;
			}
		}
	}

	.guideline-list {
		margin-left: 1.25rem;
		line-height: 1.7;

		li {
			margin-bottom: 0.5rem;
		}

		:not(pre) > code {
			background-color: var(--neutral-200);
			color: var(--font-color-primary);
			padding: 0.2rem 0.4rem;
			border-radius: 4px;
			font-family: var(--font-family-mono, monospace);
			font-size: 0.9em;
		}
	}
}
</style>
