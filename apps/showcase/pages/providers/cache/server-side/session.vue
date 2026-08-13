<template lang="pug">
h1 Session Cache Provider
p.api-description The CSessionCache provider stores data on the server side, persisting data for the duration of a user session.

p.api-alert #[b Note:] Server-side caches use the memory of the server they are running on. They may not work as expected in a stateless environment.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) CSessionCache Example
					p SessionCache ensures that temporary flow data doesn't leak beyond the user's current session. <br> <br> <b>Security Note:</b> Because Nuxt hydrates state from server to client, if the session strategy is used, data is shared and stored in the browser's <code>sessionStorage</code>. Therefore, if session strategy is used on the client side, it behaves as a <b>client-side session</b> and is not a secure server-only storage mechanism.
			template(#code)
				CodeBlock
					pre.
						import { CSessionCache } from '@katlux/providers/cache'

						const sessionCache = CSessionCache.getInstance()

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
									td key: string, nuxtApp?: any
									td Promise&lt;T | null&gt;
									td Retrieves the cached data if it exists and hasn't expired
								tr
									td set&lt;T&gt;
									td key: string, data: T, lifetime: number, nuxtApp?: any
									td Promise&lt;void&gt;
									td Stores the data with the specified lifetime in milliseconds
								tr
									td remove
									td key: string, nuxtApp?: any
									td Promise&lt;void&gt;
									td Removes a specific key from the cache
								tr
									td removeByPrefix
									td prefix: string, nuxtApp?: any
									td Promise&lt;void&gt;
									td Removes all keys starting with the specified prefix
								tr
									td getKeyList
									td nuxtApp?: any
									td Promise&lt;Array&lt;string&gt;&gt;
									td Returns a list of all active cache keys
								tr
									td getRemainingTime
									td key: string, nuxtApp?: any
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
