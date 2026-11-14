<template lang="pug">
h1 Memory Cache Provider
p.api-description The CMemoryCache provider stores cache data in the browser's memory. It is primarily used client-side during the lifetime of a single session.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="md")
					KPanel
						template(#header) CMemoryCache Example
						p The Memory Cache provider is useful for non-persistent, fast-access storage during an application session.
					CacheProviderDemo(
						strategy="Memory"
						storageTarget="In-Memory Map"
						cacheKey="users_list_page_1"
						description="Stores fetched records in an in-memory Map for instant sub-5ms repeat reads."
					)
			template(#code)
				CodeBlock
					pre.
						import { CMemoryCache } from '@katlux/providers'

						const memoryCache = CMemoryCache.getInstance()

						// Set value with 60s lifetime
						await memoryCache.set('my-key', { hello: 'world' }, 60000)

						// Retrieve value
						const value = await memoryCache.get('my-key')

						// Remove value
						await memoryCache.remove('my-key')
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
