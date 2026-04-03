<template lang="pug">
h1 IRequestOptions Interface
p.api-description Defines advanced explicit parameters passed independently into specific RequestProvider endpoints overriding active settings cleanly.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) IRequestOptions Integrations
					p Optional definitions provided executing explicitly deduplicated network calls directly parsing caching mechanisms securely globally internally.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Properties
						p.api-description Mapping structure accepted natively
						table.api-table
							thead
								tr
									th Property
									th Type
									th Description
							tbody
								tr
									td method
									td 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
									td Optional overriding execution protocol
								tr
									td body
									td any
									td JSON mapping data assigned across state transmissions natively
								tr
									td query
									td Record&lt;string, any&gt;
									td Parameter routing maps safely injected against endpoints natively
								tr
									td deduplicate
									td boolean
									td Forces instance ignoring duplicates internally securely
								tr
									td disableCache
									td boolean
									td Explicitly skips persistence entirely
								tr
									td cacheStrategy
									td NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
									td Assigns specialized active strategies gracefully
								tr
									td lifetime
									td number
									td Override millisecond timers globally mapping entries natively
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
