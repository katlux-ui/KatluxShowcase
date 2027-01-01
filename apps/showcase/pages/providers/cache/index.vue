<template lang="pug">
.cache-providers-overview
	h1 Cache Providers
	p.api-description Katlux provides pluggable client-side and server-side cache providers implementing #[code ACacheProvider] with TTL expiration, prefix invalidation, and SSR hydration support.

	KGrid(direction="column" gap="md")
		KPanel
			template(#header) Client-Side Cache Providers
			ul.provider-links
				li
					NuxtLink(to="/providers/cache/client-side/memory") Memory Cache (CMemoryCache)
					|  — Fast in-memory Map storage for single-session caching.
				li
					NuxtLink(to="/providers/cache/client-side/localstorage") LocalStorage Cache (CLocalStorageCache)
					|  — Persistent browser LocalStorage with LRU quota eviction.
				li
					NuxtLink(to="/providers/cache/client-side/indexeddb") IndexedDB Cache (CIndexedDBCache)
					|  — Asynchronous high-capacity browser IndexedDB storage.
				li
					NuxtLink(to="/providers/cache/client-side/cookie") Cookie Cache (CCookieCache)
					|  — Browser HTTP cookie caching (plus optional #[code HttpOnly] writes when running on an SSR server).

		KPanel
			template(#header) Server-Side &amp; Custom Cache Providers
			p.api-description #[em Server-side cache providers are designed for Node.js / Nuxt Nitro server environments.]
			ul.provider-links
				li
					NuxtLink(to="/providers/cache/server-side/session") Session Cache (CServerSessionCache)
					|  — Isolated per-user server session storage.
				li
					NuxtLink(to="/providers/cache/server-side/application") Application Cache (CApplicationCache)
					|  — Global Node/Nitro server-memory caching.
				li
					NuxtLink(to="/providers/cache/custom") Custom Cache Strategy
					|  — Register custom drivers via #[code CacheProviderFactory].
</template>

<script lang="ts" setup>
definePageMeta({})
</script>

<style lang="scss" scoped>
.provider-links {
	margin: 0;
	padding-left: 1.25rem;
	display: flex;
	flex-direction: column;
	gap: var(--gap-sm, 0.5rem);
}
</style>

