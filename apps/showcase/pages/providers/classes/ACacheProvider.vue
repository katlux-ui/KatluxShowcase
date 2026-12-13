<template lang="pug">
h1 ACacheProvider Abstract Class
p.api-description The foundational abstract system mapping caching functions universally shared by Client-Side and Server-Side instances.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Constructor Constraints
					p 
						| Inherited directly by singletons like 
						NuxtLink(to="/providers/cache/client-side/cookie") Cookie Cache Provider
						|  and custom cache drivers. The base constructor does not call #[code cleanupExpired()]; concrete subclasses run initialization cleanup (e.g. via #[code this.runInitialCleanup()]) after their own fields and options are initialized.
					p
						NuxtLink(to="/providers/cache/custom") 📖 View Full Custom Cache Strategy Guide
			template(#code)
				CodeBlock
					pre.
						import { ACacheProvider, CacheProviderFactory, type ICacheEntry } from '@katlux/providers'

						export class CMyCustomCache extends ACacheProvider {
						    private static instance: CMyCustomCache | null = null
						    private storage = new Map&lt;string, ICacheEntry&lt;unknown&gt;&gt;()

						    public static getInstance(): CMyCustomCache {
						        if (!this.instance) this.instance = new CMyCustomCache()
						        return this.instance
						    }

						    async getKeyList(nuxtApp?: unknown): Promise&lt;string[]&gt; {
						        return Array.from(this.storage.keys())
						    }

						    async get&lt;T&gt;(key: string, nuxtApp?: unknown): Promise&lt;T | null&gt; {
						        const entry = this.storage.get(key)
						        if (!entry) return null
						        if (Date.now() > entry.timestamp + entry.lifetime) {
						            this.storage.delete(key)
						            return null
						        }
						        return entry.data as T
						    }

						    async set&lt;T&gt;(key: string, data: T, lifetime: number, nuxtApp?: unknown): Promise&lt;void&gt; {
						        this.storage.set(key, { data, timestamp: Date.now(), lifetime })
						    }

						    async remove(key: string, nuxtApp?: unknown): Promise&lt;void&gt; {
						        this.storage.delete(key)
						    }

						    async removeByPrefix(prefix: string, nuxtApp?: unknown): Promise&lt;void&gt; {
						        for (const key of this.storage.keys()) {
						            if (key.startsWith(prefix)) this.storage.delete(key)
						        }
						    }

						    async getRemainingTime(key: string, nuxtApp?: unknown): Promise&lt;number | null&gt; {
						        const entry = this.storage.get(key)
						        if (!entry) return null
						        const remaining = (entry.timestamp + entry.lifetime) - Date.now()
						        return remaining > 0 ? remaining : null
						    }

						    async cleanupExpired(): Promise&lt;void&gt; {
						        const now = Date.now()
						        for (const [key, entry] of this.storage.entries()) {
						            if (now > entry.timestamp + entry.lifetime) this.storage.delete(key)
						        }
						    }
						}

						// Register with the factory:
						CacheProviderFactory.registerDriver('MyCustom', CMyCustomCache)
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Abstract Definition structure
						p.api-description Implemented by Katlux Katlux providers locally. All methods accept an optional `nuxtApp` payload binding context.
						table.api-table
							thead
								tr
									th Method Signature
							tbody
								tr
									td
										pre
											code
												| abstract getKeyList(nuxtApp?: unknown): Array&lt;string&gt; | Promise&lt;Array&lt;string&gt;&gt;
								tr
									td
										pre
											code
												| abstract get&lt;T&gt;(key: string, nuxtApp?: unknown): Promise&lt;T | null&gt;
								tr
									td
										pre
											code
												| abstract set&lt;T&gt;(key: string, data: T, lifetime: number, nuxtApp?: unknown): Promise&lt;void&gt;
								tr
									td
										pre
											code
												| abstract remove(key: string, nuxtApp?: unknown): Promise&lt;void&gt;
								tr
									td
										pre
											code
												| abstract removeByPrefix(prefix: string, nuxtApp?: unknown): Promise&lt;void&gt;
								tr
									td
										pre
											code
												| abstract getRemainingTime(key: string, nuxtApp?: unknown): Promise&lt;number | null&gt;
								tr
									td
										pre
											code
												| abstract cleanupExpired(): Promise&lt;void&gt;

					KPanel
						template(#header) Related Base Classes &amp; Types
						table.api-table
							thead
								tr
									th Symbol
									th Category
									th Description
							tbody
								tr
									td
										NuxtLink(to="/providers/classes/ADataProvider") ADataProvider
									td Base Class
									td Foundational abstract class for flat and tree data providers
								tr
									td
										NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
									td Base Class
									td Foundational abstract class for payload encryption providers
								tr
									td
										NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
									td Enum
									td Built-in cache backends enumeration
								tr
									td
										NuxtLink(to="/providers/types/ICacheEntry") ICacheEntry
									td Interface
									td Storage envelope schema for cached values
								tr
									td
										NuxtLink(to="/providers/cache/custom") Custom Cache Strategy Guide
									td Guide
									td Step-by-step walkthrough for extending ACacheProvider
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
