<template lang="pug">
h1 ICacheEntry Interface
p.api-description The internal record format used by all Katlux cache providers to store a cached value along with its timestamp and expiry configuration.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) About ICacheEntry
					p You typically do not create #[code ICacheEntry] objects yourself — they are managed internally by cache providers. This type is documented for completeness and for developers building custom cache provider implementations.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import type { ICacheEntry, TDataRow } from '@katlux/providers'

						// Example: what a stored cache entry looks like
						const entry: ICacheEntry&lt;{ rows: TDataRow[], rowCount: number }&gt; = {
						    data: { rows: [...], rowCount: 42 },
						    timestamp: Date.now(),   // when the entry was written
						    lifetime: 30000          // TTL in milliseconds (0 = never expires)
						}

						// A cache provider checks expiry like:
						const isExpired = entry.lifetime > 0 && (Date.now() - entry.timestamp) > entry.lifetime
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td data
							td T
							td The cached value. The generic type #[code T] is inferred from what was stored.
						tr
							td timestamp
							td number
							td Unix timestamp (ms) recorded when the entry was written. Used to compute age.
						tr
							td lifetime
							td number
							td TTL in milliseconds. #[code 0] means the entry never expires and must be invalidated manually.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
