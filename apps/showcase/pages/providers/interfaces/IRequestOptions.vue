<template lang="pug">
h1 IRequestOptions Interface
p.api-description The options bag passed to #[code RequestProvider.registerRequest()] to configure individual HTTP calls. All fields are optional — only set what you need to override the request defaults.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Examples
					p Pass options as the second argument to #[code registerRequest].
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { RequestProvider } from '@katlux/providers'
						import type { IRequestOptions } from '@katlux/providers'

						const rp = new RequestProvider()

						// 1. Simple GET with query params
						const users = await rp.registerRequest('/api/users', {
						    query: { active: true, role: 'admin' }
						})

						// 2. POST with body
						const newUser = await rp.registerRequest('/api/users', {
						    method: 'POST',
						    body: { name: 'Alice', role: 'admin' }
						})

						// 3. DELETE request
						await rp.registerRequest('/api/users', {
						    method: 'DELETE',
						    body: { id: [1, 2, 3] }
						})

						// 4. GET with caching and deduplication
						const cached = await rp.registerRequest('/api/config', {
						    cacheStrategy: 'Memory',
						    lifetime: 60000,       // cache for 1 minute
						    deduplicate: true       // ignore concurrent duplicate calls
						})

						// 5. Force fresh data, overriding cache
						const fresh = await rp.registerRequest('/api/config', {
						    disableCache: true
						})

						// 6. Custom headers (e.g. auth token)
						const secure = await rp.registerRequest('/api/admin/report', {
						    headers: { 'X-Custom-Header': 'my-value' }
						})
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				p.api-description All properties are optional.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Default
							th Description
					tbody
						tr
							td method
							td 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
							td 'GET'
							td HTTP method for the request.
						tr
							td body
							td any
							td —
							td Request body. Automatically serialized to JSON.
						tr
							td headers
							td Record&lt;string, string&gt;
							td —
							td Additional HTTP headers merged with the defaults.
						tr
							td query
							td Record&lt;string, unknown&gt;
							td —
							td URL query parameters appended to the request URL.
						tr
							td deduplicate
							td boolean
							td true
							td When #[code true], concurrent identical requests share a single in-flight promise instead of making multiple network calls.
						tr
							td disableCache
							td boolean
							td false
							td When #[code true], skips reading from and writing to the cache, guaranteeing a fresh network call.
						tr
							td cacheStrategy
							td
								NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
							td —
							td Per-request cache backend override. Takes precedence over the provider-level setting.
						tr
							td lifetime
							td number
							td 0
							td Cache TTL in milliseconds for this specific request. #[code 0] means no expiry.
						tr
							td key
							td string
							td —
							td Explicit cache key. Defaults to the request URL + serialized query if omitted.
						tr
							td cacheKey
							td string
							td —
							td Namespace / context key used by shared cache storage (e.g. to group entries for easy bulk invalidation).
						tr
							td encryption
							td
								NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
							td undefined
							td Per-request encryption override. Enables AES-256-GCM payload encryption for outbound mutation bodies and automatic decryption of inbound encrypted responses. See #[NuxtLink(to="/providers/request/encryption") Encryption & SSR Security Guide].
						tr
							td queue
							td boolean
							td false
							td When #[code true] for non-GET mutations, enqueues the operation into #[NuxtLink(to="/providers/request/request-queue") RequestQueue] for offline persistence and FIFO dispatch instead of sending immediately.
						tr
							td tags
							td string[]
							td —
							td Invalidation tags. When a mutation completes, #[NuxtLink(to="/providers/request/request-provider-registry") RequestProviderRegistry] automatically refreshes any registered providers subscribed to these tags.
						tr
							td label
							td string
							td —
							td Human-readable label displayed in the offline queue manager UI (e.g. "Saving Invoice #1024").
						tr
							td skipDecryption
							td boolean
							td false
							td If #[code true], returns the raw response without decrypting field-level ciphertexts (used for lazy page-level decryption).
						tr
							td isQuery
							td boolean
							td false
							td Marks a non-GET request (such as a #[code POST] JSON-body search query) as an idempotent read query: enables caching, in-flight deduplication, #[code refresh()] tracking, and bypasses offline mutation queuing and mutation notifications.
						tr
							td credentials
							td RequestCredentials
							td 'include'
							td Controls cookie credential transmission policy for the underlying fetch dispatch.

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
								NuxtLink(to="/providers/request/request-provider") RequestProvider
							td Class
							td HTTP engine accepting IRequestOptions
						tr
							td
								NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
							td Interface
							td Encryption options schema for payload encryption
						tr
							td
								NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
							td Class
							td Native AES-256-GCM cipher provider instance
						tr
							td
								NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
							td Enum
							td Cache strategy enumeration for cacheStrategy option
						tr
							td
								NuxtLink(to="/providers/request/encryption") Payload Encryption Guide
							td Guide
							td Architecture overview and live interactive demo
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
