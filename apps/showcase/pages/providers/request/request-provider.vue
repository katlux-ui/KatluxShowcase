<template lang="pug">
h1 Request Provider
p.api-description The RequestProvider orchestrates out-bound API requests by integrating deduplication, multiple cache strategies, and Server-Side Rendering (SSR) states.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Request Provider Architecture
						p Instead of calling `$fetch` directly everywhere, Katlux uses the RequestProvider. It ensures that identical requests running simultaneously do not trigger multiple network calls (deduplication) and automatically proxies data into configured Cache Providers.
						p 
							b Commonly used by: 
							NuxtLink(to="/providers/data/flat-api-client-side") Flat API ClientSide DataProvider
							| , 
							NuxtLink(to="/providers/data/flat-api-server-side") Flat API ServerSide DataProvider
							| , and tree API data providers.
					KPanel
						template(#header) Interactive Example
						KGrid(align="center")
							KButton(@click="fetchData") Fetch Data
							KButton(@click="refreshData") Refresh (Hard)
						KGrid(v-if="loading" align="center")
							KLoader(:loading="true" size="small")
							span Loading...
						KGrid(direction="column" v-if="receivedData")
							p Data received via #[code onDataReceived]:
							pre {{ JSON.stringify(receivedData, null, 2) }}
			template(#code)
				CodeBlock
					pre.
						import { RequestProvider, ECacheStrategy } from '@katlux/providers'

						const requestProvider = new RequestProvider()
						requestProvider.setCacheProvider(ECacheStrategy.Memory)
						requestProvider.setCacheLifetime(60000)

						// Registers a request. Automatically deduplicates and caches the result.
						const result = await requestProvider.registerRequest('/api/v1/resource', {
						    method: 'GET',
						    deduplicate: true
						})
						
						// Setup callback for when data is received
						requestProvider.onDataReceived((data) => {
						    console.log('Received data:', data)
						})
						
						// Later, trigger a hard refresh overriding cache
						await requestProvider.refresh(true)
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Constructor Properties
						p.api-description Optional configuration parameters passed when initializing a new RequestProvider.
						table.api-table
							thead
								tr
									th Property
									th Type
									th Description
							tbody
								tr
									td provider
									td 
										NuxtLink(to="/providers/classes/ACacheProvider") ACacheProvider
										|  | 
										NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
										|  | string
									td
										| Sets the active persistence strategy using a built-in 
										NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
										| , a 
										NuxtLink(to="/providers/cache/custom") custom registered strategy name
										| , or an 
										NuxtLink(to="/providers/classes/ACacheProvider") ACacheProvider
										|  singleton instance.
								tr
									td lifetime
									td number
									td Sets the default tracking TTL assigned to generated cache entries in milliseconds.
								tr
									td tags
									td string[]
									td
										| Optional list of associated tags for automatic registration with 
										NuxtLink(to="/providers/request/request-provider-registry") RequestProviderRegistry
										| .
								tr
									td deduplicate
									td boolean
									td Enables/disables implicit request merging for overlapping API pulls.
					KPanel
						template(#header) Methods & Options
						p.api-description Public methods and options available on the RequestProvider instance
						table.api-table
							thead
								tr
									th Item
									th Type / Params
									th Description
							tbody
								tr
									td setCacheProvider
									td
										| (strategy: 
										NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
										|  | string | 
										NuxtLink(to="/providers/classes/ACacheProvider") ACacheProvider
										|  | null)
									td
										| Sets the active cache strategy (built-in 
										NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
										| , 
										NuxtLink(to="/providers/cache/custom") custom registered strategy name
										| , or direct 
										NuxtLink(to="/providers/classes/ACacheProvider") ACacheProvider
										|  instance)
								tr
									td setCacheLifetime
									td (ms: number)
									td Configures the duration for which successful requests should be cached
								tr
									td registerRequest
									td
										| (url: string, options: 
										NuxtLink(to="/providers/interfaces/IRequestOptions") IRequestOptions
										| )
									td
										| Executes the request. For non-GET with queue:true, enqueues the mutation into 
										NuxtLink(to="/providers/request/request-queue") RequestQueue
										| .
								tr
									td options.tags
									td string[]
									td
										| Tag array. When a mutation finishes, 
										NuxtLink(to="/providers/request/request-provider-registry") RequestProviderRegistry
										|  refreshes all GET providers with these tags.
								tr
									td options.queue
									td boolean
									td
										| When true for non-GET requests, enqueues the operation into 
										NuxtLink(to="/providers/request/request-queue") RequestQueue
										|  for offline/manual flush.
								tr
									td options.label
									td string
									td Human-readable label for queued mutations displayed in offline queue UI.
								tr
									td clearCache
									td () => Promise&lt;void&gt;
									td Erases the cache entries specific to this RequestProvider instance
								tr
									td refresh
									td (hardRefresh: boolean = false)
									td Re-runs the last registered request. Cache will only be overridden if hardRefresh is true.
								tr
									td onDataReceived
									td (callback: Function)
									td Registers a callback to be triggered when data is successfully received by this provider.
								tr
									td setEncryption
									td
										| (opts: 
										NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
										| )
									td
										| Configures in-flight payload encryption &amp; decryption via 
										NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
										|  or custom 
										NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
										| . Client-only weak-reference tracking avoids SSR retention and cross-user cipher leaks. See #[NuxtLink(to="/providers/request/encryption") Payload Encryption Guide].
								tr
									td clearEncryption
									td () => void
									td Disposes cached cipher instances, clears encryption options, and unregisters the provider from client cipher resolution.
								tr
									td dispose
									td () => void
									td Tears down the provider by clearing encryption and cached ciphers, unregistering from RequestProviderRegistry, and releasing cached request state and callbacks.
								tr
									td RequestProvider.setContextResolver
									td (resolver?: (options?: IRequestOptions) =&gt; any) =&gt; void
									td Registers a custom per-request SSR context resolver. Ambient SSR context is always resolved dynamically per request with isolated fallback to AsyncLocalStorage (never captured at constructor time) to prevent cross-request cookie leaks on singleton providers.
								tr
									td options.encryption
									td
										NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
									td Per-request encryption override options.

					KPanel
						template(#header) Related Classes, Interfaces &amp; Documentation
						table.api-table
							thead
								tr
									th Symbol
									th Category
									th Description
							tbody
								tr
									td
										NuxtLink(to="/providers/interfaces/IRequestOptions") IRequestOptions
									td Interface
									td Per-request options configuration schema
								tr
									td
										NuxtLink(to="/providers/request/request-provider-registry") RequestProviderRegistry
									td Class
									td Tag-based provider registry for automatic cache revalidation
								tr
									td
										NuxtLink(to="/providers/request/request-queue") RequestQueue
									td Class
									td Offline persistent queue for background mutation replay
								tr
									td
										NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
									td Interface
									td In-flight and data provider encryption options
								tr
									td
										NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
									td Class
									td Hardware-accelerated Web Crypto cipher provider
								tr
									td
										NuxtLink(to="/providers/classes/ACacheProvider") ACacheProvider
									td Base Class
									td Base class for custom and built-in cache backends
								tr
									td
										NuxtLink(to="/providers/request/encryption") Payload Encryption Guide
									td Guide
									td Architecture walkthrough and interactive cryptographic sandbox
</template>

<script lang="ts" setup>
	import { ref } from 'vue'
	import { RequestProvider, ECacheStrategy } from '@katlux/providers'

	const requestProvider = new RequestProvider()
	requestProvider.setCacheProvider(ECacheStrategy.Memory)
	requestProvider.setCacheLifetime(60000)

	const loading = ref(false)
	const receivedData = ref<unknown>(null)

	requestProvider.onDataReceived((data) => {
		// Just take the first few items to not overflow the screen
		const maybeResult = data as { rows?: unknown[] } | null
		receivedData.value = Array.isArray(maybeResult?.rows) ? maybeResult.rows.slice(0, 3) : data
	})

	const fetchData = async () => {
		loading.value = true
		await requestProvider.registerRequest('/api/exampleDataList', { method: 'GET' })
		loading.value = false
	}

	const refreshData = async () => {
		loading.value = true
		await requestProvider.refresh(true)
		loading.value = false
	}

	definePageMeta({})
</script>

<style lang="sass"></style>
