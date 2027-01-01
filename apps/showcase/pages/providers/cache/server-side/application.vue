<template lang="pug">
h1 Application Cache Provider
p.api-description The CApplicationCache provider stores data on the server side using the memory space of the Node application/Nitro server. It is exclusively for server-side operations and persists until the server restarts.

p.api-alert #[b Server-Side Feature (Nuxt / Node.js):] Stores entries in server memory (best suited for stateful servers). For browser-side caching in Vue 3 or Nuxt clients, use #[code CMemoryCache], #[code CLocalStorageCache], or #[code CIndexedDBCache].

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="md")
					KPanel
						template(#header) CApplicationCache Example
						p Application Cache is ideal for global server-side data (such as main page product lists or category trees) that should be shared across all visitors on the Node.js server. It persists until expiration or server restart, and is never hydrated to the client.
					CacheProviderDemo(
						strategy="Application"
						storageTarget="Server Application Map"
						cacheKey="global_catalog_cache"
						description="Caches shared application-wide payloads in Nitro server memory across concurrent requests."
					)
			template(#code)
				CodeBlock
					pre.
						import { CApplicationCache } from '@katlux/providers'

						const appCache = CApplicationCache.getInstance()

						// Only runs in the server environment
						await appCache.set('server-key', { config: true }, 3600000)
						const data = await appCache.get('server-key')
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Constructor Properties
						p.api-description Configuration options passed when initializing the provider
						table.api-table
							thead
								tr
									th Property
									th Type
									th Description
							tbody
								tr
									td getInstance()
									td Singleton Method
									td This provider utilizes the Singleton pattern and takes no constructor parameters.
					KPanel
						template(#header) Methods & Reactive Properties
						p.api-description 
							| Standard methods inherited from 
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
									td Retrieves the cached data if it exists and hasn't expired
								tr
									td set&lt;T&gt;
									td key: string, data: T, lifetime: number, nuxtApp?: unknown
									td Promise&lt;void&gt;
									td Stores the data with the specified lifetime in milliseconds
								tr
									td remove
									td key: string, nuxtApp?: unknown
									td Promise&lt;void&gt;
									td Removes a specific key from the cache
								tr
									td removeByPrefix
									td prefix: string, nuxtApp?: unknown
									td Promise&lt;void&gt;
									td Removes all keys starting with the specified prefix
								tr
									td getKeyList
									td nuxtApp?: unknown
									td Promise&lt;Array&lt;string&gt;&gt;
									td Returns a list of all active cache keys
								tr
									td getRemainingTime
									td key: string, nuxtApp?: unknown
									td Promise&lt;number | null&gt;
									td Returns the remaining lifetime of a key in milliseconds
								tr
									td cleanupExpired
									td 
									td Promise&lt;void&gt;
									td Forces cleanup of all expired cache entries
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
