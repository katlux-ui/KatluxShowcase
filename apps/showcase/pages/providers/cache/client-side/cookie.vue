<template lang="pug">
h1 Cookie Cache Provider
p.api-description The CCookieCache provider utilizes HTTP Cookies to store cache data in the browser and, when using Nuxt SSR, shares cookies with the server. #[em (#[code HttpOnly] writes apply on the server side during SSR; browser JavaScript ignores #[code HttpOnly].)]

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="md")
					KPanel
						template(#header) CCookieCache Example
						p The Cookie Cache Provider is useful when you need cache data to be readily available on both the client side and the server side without a separate payload sync.
					CacheProviderDemo(
						strategy="Cookie"
						storageTarget="Browser Cookie"
						cacheKey="user_session_pref"
						description="Persists compact cache payloads in Browser Cookies shared between client and SSR."
					)
			template(#code)
				CodeBlock
					pre.
						import { CCookieCache } from '@katlux/providers'

						// 1. Configure the singleton instance
						const cookieCache = CCookieCache.getInstance()
						cookieCache.configure({
						  sameSite: 'strict', // 'strict' | 'lax' | 'none' (default: 'lax')
						  secure: true,       // Auto-detected from request protocol if omitted
						  httpOnly: true,     // Effective on server-side SSR cookie writes
						  path: '/'           // Cookie path scope (default: '/')
						})

						// 2. Or create an instance with custom options
						const customCookieCache = new CCookieCache({
						  sameSite: 'lax',
						  path: '/portal'
						})

						// Note: Browser cookies are capped at ~4KB and sent with every request.
						await cookieCache.set('cookie-key', { theme: 'dark' }, 86400000)
						const value = await cookieCache.get('cookie-key')
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Constructor & Configuration
						p.api-description Configuration options passed when initializing or updating the provider
						table.api-table
							thead
								tr
									th Property / Method
									th Signature
									th Description
							tbody
								tr
									td getInstance()
									td static getInstance(): CCookieCache
									td Retrieves the singleton instance of the Cookie Cache provider.
								tr
									td constructor
									td constructor(options?: ICookieCacheOptions)
									td Instantiates a new Cookie Cache provider with optional security settings.
								tr
									td configure
									td configure(options: ICookieCacheOptions): void
									td Updates sameSite, secure, httpOnly, or path settings on the instance.
					KPanel
						template(#header) ICookieCacheOptions Interface
						p.api-description Security flags and parameters for cookie writes
						table.api-table
							thead
								tr
									th Option
									th Type
									th Default
									th Description
							tbody
								tr
									td sameSite
									td 'strict' | 'lax' | 'none'
									td 'lax'
									td Baseline CSRF defense flag for browser requests.
								tr
									td secure
									td boolean
									td auto
									td When omitted, automatically detects https from protocol. Set explicitly to force on/off.
								tr
									td httpOnly
									td boolean
									td true
									td Effective for cookies written during server-side SSR execution. (Browsers ignore client-side HttpOnly).
								tr
									td path
									td string
									td '/'
									td Scope path for which the cookie is valid.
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
