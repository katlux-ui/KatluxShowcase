<template lang="pug">
.providers-landing
	h1 Providers
	p.api-description #[code @katlux/providers] is the isomorphic data and caching layer for Katlux applications. It abstracts HTTP communication, client/server state management, and pluggable cache strategies into a unified #[code ADataProvider] interface that all data-consuming components accept.

	KGrid(direction="column" gap="lg")
		section
			h2.section-title Description
			KGrid(gap="lg")
				KPanel
					template(#header) 🔄 Data Providers
					p Manage data fetching, pagination, filtering and sorting across flat and tree structures. Choose from four variants per data type: Client-local, Server-local, API-client, and API-server — all sharing the same reactive interface. Includes sequential background batch ingestion (#[code batchSize]) for instantaneous UI rendering of large datasets.
					KGrid
						p
							NuxtLink(to="/providers/types/IBatchProgress") 📊 IBatchProgress Telemetry
						p
							NuxtLink(to="/providers/types/IBatchLoadedEvent") ⚡ IBatchLoadedEvent Telemetry
						p
							NuxtLink(to="/providers/types/IDataProviderOptions") ⚙️ IDataProviderOptions Configuration
				KPanel
					template(#header) 💾 Cache Providers
					p Plug-in caching backends with a single option. Available strategies: #[code Memory], #[code Session], #[code LocalStorage], #[code IndexedDB], #[code Cookie], #[code Application] (server-side), or register your own custom cache strategy.
					p
						NuxtLink(to="/providers/cache/custom") 📖 View Custom Cache Strategy Guide
				KPanel
					template(#header) 🌐 Request Provider
					p The underlying HTTP engine powering all API-based data providers. Supports deduplication, queuing, cache-key namespacing, and SSR cookie forwarding.
					p
						NuxtLink(to="/providers/request/request-provider") 📖 View RequestProvider Documentation
				KPanel
					template(#header) ⚡ Offline Queue (RequestQueue)
					p Persistent PWA offline mutation queue supporting IndexedDB, LocalStorage, and Memory backends with FIFO flushing and dead-letter error handling.
					p
						NuxtLink(to="/providers/request/request-queue") 📖 View RequestQueue Documentation
				KPanel
					template(#header) 🏷️ Provider Registry (RequestProviderRegistry)
					p Framework-agnostic tag registry mapping providers to resource tags. Automatically refreshes GET data upon mutation completion.
					p
						NuxtLink(to="/providers/request/request-provider-registry") 📖 View Registry & Composables Documentation
				KPanel
					template(#header) 🔐 Payload Encryption & SSR Security
					p Zero-dependency, hardware-accelerated AES-256-GCM client-side encryption pipeline. Protects sensitive data (PII, financial records, GDPR-regulated fields) by encrypting payloads before transmission and decrypting transparently on the client. Features an SSR security guard (#[code decryptOnSSR: false]) that prevents plaintext from ever entering server memory or SSR transfer payloads.
					KGrid
						p
							NuxtLink(to="/providers/request/encryption") 📖 View Encryption & SSR Security Guide
						p
							NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider Class
						p
							NuxtLink(to="/providers/classes/AEncryptionProvider") 🏛️ AEncryptionProvider Base Class
						p
							NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") 📋 IProviderEncryptionOptions Interface
						p
							NuxtLink(to="/providers/interfaces/IEncryptionProvider") 🔌 IEncryptionProvider Interface
				KPanel
					template(#header) ⚡ Vue 3 Reactivity & Virtualization Composables
					p Idiomatic Vue 3 composables bridging headless data providers to reactive UI components, Pinia stores, and high-performance DOM viewport virtualization:
					KGrid
						p
							NuxtLink(to="/providers/composables/useDataProvider") 🔗 useDataProvider Composable
						p
							NuxtLink(to="/providers/composables/useVirtualDataset") 🚀 useVirtualDataset Composable

		KPanel
			template(#header) Installation
			p Install the providers package alongside the core toolkit:
			CodeBlock(lang="bash")
				pre.
					npm install @katlux/providers@alpha @katlux/toolkit@alpha
			p.api-description Configure provider defaults for your framework:
			KTabs
				KTabItem(title="Vue 3 (Vite)" :isOpen="true")
					p.api-description #[code katlux()] auto-imports provider classes and enums automatically. Set project-level defaults via #[code createKatlux()] (or #[code setGlobalDataProviderConfig()]):
					CodeBlock(lang="typescript")
						pre.
							// src/main.ts
							app.use(createKatlux({
							    katluxProviders: {
							        locale: 'en-US'
							    }
							}))
				KTabItem(title="Nuxt 3")
					CodeBlock(lang="typescript")
						pre.
							// nuxt.config.ts
							export default defineNuxtConfig({
							    modules: ['@katlux/toolkit'],
							    build: {
							        transpile: ['@katlux/providers', '@katlux/toolkit']
							    },
							    imports: {
							        global: true,
							        transform: {
							            include: [/[\\/]node_modules[\\/]@katlux[\\/]providers/]
							        }
							    },
							    vite: {
							        optimizeDeps: { exclude: ['@katlux/providers'] }
							    }
							})
			p.api-description #[strong Server-Side Features:] Using Nuxt or Node.js also unlocks #[code SSR: true] hydration, Nitro routes, #[code CServerSessionCache], #[code CApplicationCache], #[code CNodeCryptoEncryptionProvider], and server-written #[code HttpOnly] cookies. See #[NuxtLink(to="/home/install#compatibility") Vue 3 &amp; Nuxt 3 Compatibility].

		KPanel
			template(#header) Basic Usage
			p Import the provider class you need (#[code CAPIFlatClientDataProvider] for Vue 3 / CSR apps, or #[code CAPIFlatServerDataProvider] for Nuxt SSR), call #[code setAPIUrl()] or #[code setData()], and pass the instance directly to any data-consuming component.
			CodeBlock(lang="typescript")
				pre.
					import { CAPIFlatClientDataProvider, ECacheStrategy } from '@katlux/providers'

					const provider = new CAPIFlatClientDataProvider({
					    pageSize: 20,
					    cacheStrategy: ECacheStrategy.Memory,
					    cacheLifetime: 60_000
					})

					await provider.setAPIUrl('/api/v1/users')
			CodeBlock(lang="vue")
				pre(v-pre).
					&lt;template lang="pug"&gt;
					KDatatable(
					    :dataProvider="provider"
					    :visibleFields="['id', 'name', 'role']"
					)
					&lt;/template&gt;
</template>

<script lang="ts" setup>
// Providers section landing page
</script>

<style lang="scss" scoped>
.providers-landing {
	padding-bottom: var(--gap-lg, 2rem);

	.section-title {
		font-size: 1.25rem;
		font-weight: 700;
		margin-bottom: 1rem;
		color: var(--font-color-heading, #111827);
	}

	p {
		margin-bottom: 1rem;
		line-height: 1.6;
	}
}
</style>
