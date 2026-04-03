<template lang="pug">
h1 IRowAction Interface
p.api-description Maps dedicated callable actions nested locally against explicit rows within advanced mapping datatables gracefully gracefully.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Integration Properties
					p Resolves natively directly onto rendered data actions cleanly injecting interactive features cleanly globally natively.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Properties
						p.api-description Callable method signatures executing natively safely
						table.api-table
							thead
								tr
									th Property
									th Type
									th Description
							tbody
								tr
									td label
									td string
									td Textual description binding automatically locally
								tr
									td icon?
									td string
									td Optional embedded SVG icon representation identifier gracefully
								tr
									td action
									td (row: any) =&gt; void
									td Functional callback inherently passing local state targets natively natively locally
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
