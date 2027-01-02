<template lang="pug">
h1 Session Cache Provider
p.api-description The CServerSessionCache provider stores data on the server side, persisting data for the duration of a user session.

p.api-alert #[b Server-Side Feature (Nuxt / Node.js):] Stores entries in server memory (best suited for stateful servers). For browser-side caching in Vue 3 or Nuxt clients, use #[code CMemoryCache], #[code CLocalStorageCache], or #[code CIndexedDBCache].

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="md")
					KPanel
						template(#header) CServerSessionCache Example
						p CServerSessionCache provides server-side in-memory caching isolated per user session (using the user's session identifier). Like traditional server sessions (PHP-style), it persists across requests for that specific user session on stateful Node.js servers, and is never hydrated to the client.
					CacheProviderDemo(
						strategy="ServerSession"
						storageTarget="SessionStorage (Server Session)"
						cacheKey="wizard_step_data"
						description="Reads and writes isolated per-session entries on the Nitro server without client hydration."
					)
			template(#code)
				CodeBlock
					pre.
						import { CServerSessionCache } from '@katlux/providers'

						const sessionCache = CServerSessionCache.getInstance()

						// Only runs in the server session environment
						await sessionCache.set('temp-wizard-data', { step: 2 }, 3600000)
						const data = await sessionCache.get('temp-wizard-data')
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
