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
					template(#header) Framework-Agnostic Architecture
					p The #[code @katlux/providers] package is a 100% standalone, zero-framework-dependency TypeScript library. It works seamlessly in Node.js, CLI applications, Vanilla JS, React, Svelte, and Vue 3 / Nuxt 3.
					ul.guideline-list
						li #[strong Data Providers:] #[code CFlatClientDataProvider], #[code CFlatServerDataProvider], #[code CTreeClientDataProvider], #[code CTreeServerDataProvider], #[code CAPIFlatClientDataProvider], #[code CAPIFlatServerDataProvider] - handle client/server filtering, sorting, pagination, and tree hierarchies.
						li #[strong Observer Pattern:] Standalone event-driven updates via #[code provider.subscribe((state) => ...)] and snapshot retrieval via #[code provider.getState()].
						li #[strong Vue 3 Bridge:] Use #[code useDataProvider(provider)] from #[code @katlux/toolkit] for idiomatic Vue refs with automatic lifecycle cleanup (#[code onScopeDispose]) and zero SSR memory leaks.
						li #[strong Backward Compatibility:] Existing code accessing #[code provider.pageData.value], #[code provider.loading.value], or #[code provider.currentPage.value] continues to function seamlessly with zero breaking changes.
						li #[strong Cache Providers:] Isomorphic caching mechanisms including Cookie, IndexedDB, Memory, LocalStorage, Application Cache, and Session Cache strategies.
						li #[strong Request Providers:] Encapsulated API fetchers with automatic retry logic, caching strategies (#[code ECacheStrategy]), request deduplication, and error handling.
					.info-banner
						p For full monorepo environment setup and local dev commands, visit the #[NuxtLink(to="/developers/showcase") Katlux Showcase Development] guide.

				KPanel
					template(#header) Package Structure
					CodeBlock(lang="text")
						pre.
							packages/katlux-providers/
							├── services/
							│   ├── DataProvider/   # ADataProvider, AAPIDataProvider, Flat & Tree providers
							│   ├── CacheProvider/  # CMemoryCache, CIndexedDBCache, CLocalStorageCache, etc.
							│   ├── RequestProvider/# RequestProvider, RequestQueue, RequestProviderRegistry
							│   ├── utils/          # filterLogic, sortLogic, debounce, compatRef
							│   ├── types.ts        # Interfaces, enums & type definitions
							│   └── index.ts        # Package export barrel
							├── package.json
							└── tsconfig.json

		KTabItem(title="Vue 3 & Custom Implementation")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Vue 3 Composable Bridge (useDataProvider)
					p In Vue 3 and Nuxt 3 components, use #[code useDataProvider] from #[code @katlux/toolkit] to reactively bridge any provider:
					CodeBlock(lang="typescript")
						pre.
							import { CFlatClientDataProvider } from '@katlux/providers'
							import { useDataProvider } from '#toolkit/composables/useDataProvider'

							const provider = new CFlatClientDataProvider({ pageSize: 10 })
							provider.setData(myItems)

							// Reactive Vue 3 refs with auto-cleanup on unmount / scope dispose:
							const {
							  pageData,
							  rowCount,
							  loading,
							  currentPage,
							  pageSize,
							  setFilter,
							  setCurrentPage,
							  refresh
							} = useDataProvider(provider)

				KPanel
					template(#header) Implementing Custom Data Providers
					p Extend the base data provider class #[code ADataProvider] to implement custom backends:
					CodeBlock(lang="typescript")
						pre.
							import { ADataProvider, type IDataProviderOptions } from '@katlux/providers'

							export class CustomBackendDataProvider extends ADataProvider {
							  constructor(options?: IDataProviderOptions) {
							    super(options)
							  }

							  async loadPageData(options?: { disableCache?: boolean }): Promise&lt;void&gt; {
							    this.loading.value = true
							    this.error.value = null
							    try {
							      const res = await myFetchApi({
							        page: this.currentPage.value,
							        size: this.pageSize.value,
							        filter: this.filter.value,
							        sort: this.sortList.value,
							      })
							      this.pageData.value = res.items
							      this.rowCount.value = res.total
							    } catch (err) {
							      this.error.value = err
							    } finally {
							      this.loading.value = false
							      this.notify()
							    }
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
