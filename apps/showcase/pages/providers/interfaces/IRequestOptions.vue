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
						import { RequestProvider } from '@katlux/providers/request'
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
							td Record&lt;string, any&gt;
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
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
