<template lang="pug">
h1 Custom Cache Strategy
p.api-description Learn how to implement custom persistence backends (e.g. Redis, WebWorker, IndexedDB LRU, or BroadcastChannel) by extending #[code ACacheProvider] and registering them via #[code CacheProviderFactory].

KTabs
	KTabItem(title="Guide & Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) 🛠️ Step-by-Step Custom Driver Setup
					p Katlux allows you to plug any custom caching driver into #[code RequestProvider] and data providers without modifying core toolkit code.
					ul
						li
							strong 1. Subclass ACacheProvider: 
							| Implement the standard contract (get, set, remove, removeByPrefix, getKeyList, getRemainingTime, cleanupExpired).
						li
							strong 2. Register with CacheProviderFactory: 
							| Use #[code CacheProviderFactory.registerDriver()] with an async dynamic loader for optimal tree-shaking, or pass the class directly.
						li
							strong 3. Use Anywhere: 
							| Pass your strategy name directly to #[code RequestProvider], #[code CAPIFlatServerDataProvider], or fetch it via #[code CacheProviderFactory.getProvider()].

			template(#code)
				CodeBlock
					pre.
						// 1. Define your custom cache driver (e.g. ~/services/cache/CMyCustomCache.ts)
						import { ACacheProvider, type ICacheEntry, type ECacheStrategy } from '@katlux/providers'

						export class CMyCustomCache extends ACacheProvider {
						    private static instance: CMyCustomCache | null = null
						    private storage = new Map&lt;string, ICacheEntry&lt;unknown&gt;&gt;()

						    public static getInstance(): CMyCustomCache {
						        if (!this.instance) {
						            this.instance = new CMyCustomCache()
						        }
						        return this.instance
						    }

						    async getKeyList(nuxtApp?: unknown): Promise&lt;string[]&gt; {
						        return Array.from(this.storage.keys())
						    }

						    async get&lt;T&gt;(key: string, nuxtApp?: unknown): Promise&lt;T | null&gt; {
						        const entry = this.storage.get(key)
						        if (!entry) return null
						        if (Date.now() > entry.timestamp + entry.lifetime) {
						            this.storage.delete(key)
						            return null
						        }
						        return entry.data as T
						    }

						    async set&lt;T&gt;(key: string, data: T, lifetime: number, nuxtApp?: unknown): Promise&lt;void&gt; {
						        this.storage.set(key, { data, timestamp: Date.now(), lifetime })
						    }

						    async remove(key: string, nuxtApp?: unknown): Promise&lt;void&gt; {
						        this.storage.delete(key)
						    }

						    async removeByPrefix(prefix: string, nuxtApp?: unknown): Promise&lt;void&gt; {
						        for (const key of this.storage.keys()) {
						            if (key.startsWith(prefix)) this.storage.delete(key)
						        }
						    }

						    async getRemainingTime(key: string, nuxtApp?: unknown): Promise&lt;number | null&gt; {
						        const entry = this.storage.get(key)
						        if (!entry) return null
						        const remaining = (entry.timestamp + entry.lifetime) - Date.now()
						        return remaining > 0 ? remaining : null
						    }

						    async cleanupExpired(): Promise&lt;void&gt; {
						        const now = Date.now()
						        for (const [key, entry] of this.storage.entries()) {
						            if (now > entry.timestamp + entry.lifetime) {
						                this.storage.delete(key)
						            }
						        }
						    }
						}

						// 2. Register driver in a Nuxt plugin or app initialization
						import { CacheProviderFactory } from '@katlux/providers'

						// Option A: Code-split dynamic loader (Recommended)
						CacheProviderFactory.registerDriver('MyCustom', async () => {
						    const { CMyCustomCache } = await import('~/services/cache/CMyCustomCache')
						    return CMyCustomCache
						})

						// Option B: Synchronous pre-bundled driver
						// CacheProviderFactory.registerDriver('MyCustom', CMyCustomCache)

						// 3. Consume the strategy in RequestProvider or Data Providers
						import { RequestProvider, CAPIFlatServerDataProvider } from '@katlux/providers'

						// Using with RequestProvider
						const request = new RequestProvider('MyCustom' as unknown as ECacheStrategy, 60_000)

						// Using with DataProvider
						const dataProvider = new CAPIFlatServerDataProvider({
						    pageSize: 20,
						    cacheStrategy: 'MyCustom' as unknown as ECacheStrategy,
						    cacheLifetime: 300_000
						})

						// Directly retrieving via factory
						const cache = await CacheProviderFactory.getProvider('MyCustom')

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Factory Registration Methods
				p.api-description Methods on #[code CacheProviderFactory] for managing custom cache drivers
				table.api-table
					thead
						tr
							th Method
							th Parameters
							th Returns
							th Description
					tbody
						tr
							td registerDriver
							td strategy: string, loaderOrClass: CacheDriverLoader | { getInstance: () => ACacheProvider }
							td void
							td Registers a custom strategy name mapped to a dynamic loader or class object.
						tr
							td getProvider
							td strategy: ECacheStrategy | string
							td Promise&lt;ACacheProvider | null&gt;
							td Asynchronously loads and returns the singleton instance for the strategy.
						tr
							td getProviderSync
							td strategy: ECacheStrategy | string
							td ACacheProvider | undefined
							td Synchronously returns the singleton instance if already resolved.
						tr
							td clearInstances
							td (none)
							td void
							td Clears cached singleton instances.
			KPanel
				template(#header) ACacheProvider Abstract Contract
				p.api-description 
					| Methods required when extending 
					NuxtLink(to="/providers/classes/ACacheProvider") ACacheProvider
				table.api-table
					thead
						tr
							th Method
							th Parameters
							th Returns
							th Description
					tbody
						tr
							td get&lt;T&gt;
							td key: string, nuxtApp?: unknown
							td Promise&lt;T | null&gt;
							td Retrieves cached value or null if expired/missing
						tr
							td set&lt;T&gt;
							td key: string, data: T, lifetime: number, nuxtApp?: unknown
							td Promise&lt;void&gt;
							td Stores the value with lifetime in milliseconds
						tr
							td remove
							td key: string, nuxtApp?: unknown
							td Promise&lt;void&gt;
							td Removes a single entry by key
						tr
							td removeByPrefix
							td prefix: string, nuxtApp?: unknown
							td Promise&lt;void&gt;
							td Removes all entries matching key prefix
						tr
							td getKeyList
							td nuxtApp?: unknown
							td Promise&lt;Array&lt;string&gt;&gt; | Array&lt;string&gt;
							td Returns list of all active cache keys
						tr
							td getRemainingTime
							td key: string, nuxtApp?: unknown
							td Promise&lt;number | null&gt;
							td Returns remaining TTL in milliseconds
						tr
							td cleanupExpired
							td (none)
							td Promise&lt;void&gt;
							td Evicts all expired cache entries
</template>

<script lang="ts" setup>
definePageMeta({})
</script>

<style lang="sass"></style>
