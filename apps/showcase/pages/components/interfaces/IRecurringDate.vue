<template lang="pug">
h1 IRecurringDate Interface
p.api-description Complex calendar architectural schema handling logical event duplication across arbitrary boundaries iteratively recursively properly.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Recursion Logic
					p Parses deeply formatted object execution limits actively applying structural boundaries properly effortlessly natively gracefully explicitly.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Properties
						p.api-description Deep execution map explicitly inherently organically dynamically securely
						table.api-table
							thead
								tr
									th Property
									th Type
									th Description
							tbody
								tr
									td startDate?
									td Date | string
									td Optional initialization point explicitly resolving organically natively explicitly implicitly safely
								tr
									td endDate?
									td Date | string
									td Limit execution bounding locally deeply recursively dynamically implicitly flawlessly natively
								tr
									td occurrenceCountLimit?
									td number
									td Execution bounds securely strictly applying iterations locally seamlessly explicitly natively
								tr
									td recurringRules
									td IRecurringRule[]
									td Mandatory configuration object inherently injecting logical limits dynamically natively
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
