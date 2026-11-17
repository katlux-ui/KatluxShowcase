<template lang="pug">
h1 LocalStorage Cache Provider
p.api-description The CLocalStorageCache provider stores data synchronously in the browser's LocalStorage API. It is ideal for persistent, string-based cache on the client side.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="md")
					KPanel
						template(#header) CLocalStorageCache Example
						p Data stored in LocalStorage persists across browser sessions. Be mindful of the 5MB domain limit.
					CacheProviderDemo(
						strategy="LocalStorage"
						storageTarget="LocalStorage"
						cacheKey="app_products_cache"
						description="Persists JSON payloads in browser LocalStorage across reloads with automatic TTL eviction."
					)
			template(#code)
				CodeBlock
					pre.
						import { CLocalStorageCache } from '@katlux/providers'

						const lsCache = CLocalStorageCache.getInstance()

						// Only runs in the browser environment
						await lsCache.set('user-settings', { theme: 'dark' }, 31536000000) // 1 year
						const data = await lsCache.get('user-settings')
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
