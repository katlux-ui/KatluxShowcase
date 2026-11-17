<template lang="pug">
h1 IndexedDB Cache Provider
p.api-description The CIndexedDBCache provider is an asynchronous, client-side caching layer using the browser's IndexedDB.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="md")
					KPanel
						template(#header) CIndexedDBCache Example
						p Ideal for large, robust, and permanent data storage on the client client-side without bogging down the main thread or hitting storage limits typical of LocalStorage.
					CacheProviderDemo(
						strategy="IndexedDB"
						storageTarget="IndexedDB DB"
						cacheKey="large_dataset_store"
						description="Persists structured payloads asynchronously in browser IndexedDB for larger datasets."
					)
			template(#code)
				CodeBlock
					pre.
						import { CIndexedDBCache } from '@katlux/providers'

						const idbCache = CIndexedDBCache.getInstance()

						// Only runs in the browser environment
						await idbCache.set('large-data', { items: [...] }, 86400000)
						const data = await idbCache.get('large-data')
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
