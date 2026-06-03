<template lang="pug">
h1 Cookie Cache Provider
p.api-description The CCookieCache provider utilizes HTTP Cookies to store cache data. It is shared between the Client Side and Server Side during SSR.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) CCookieCache Example
					p The Cookie Cache Provider is useful when you need cache data to be readily available on both the client side and the server side without a separate payload sync.
			template(#code)
				CodeBlock
					pre.
						import { CCookieCache } from '@katlux/providers/cache'

						const cookieCache = CCookieCache.getInstance()

						// Note: Cookies have size constraints (usually 4KB)
						await cookieCache.set('cookie-key', 'value', 86400000)
						const value = await cookieCache.get('cookie-key')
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
									td Promise&lt;Array&lt;string&gt;&gt;>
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
