<template lang="pug">
h1 ITreeViewColumn Interface
p.api-description Defines structural column metadata assigning fields, headers, and dynamic component injection across TreeView grids globally.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Component Constraints
					p Injected directly via `columns` array properties into `&lt;KTreeView&gt;` globally natively parsing field mapping safely natively.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Properties
						p.api-description ITreeViewColumn accepted map securely
						table.api-table
							thead
								tr
									th Property
									th Type
									th Description
							tbody
								tr
									td field
									td string
									td Map directly onto nested JSON structure values natively
								tr
									td header
									td string
									td Text string mapping onto column identification natively
								tr
									td component?
									td string
									td String reference dynamically resolving injected Vue components globally
								tr
									td componentProps?
									td any
									td Property injections passed natively inside dynamically rendered internal columns natively
								tr
									td width?
									td string
									td Explicit CSS width (e.g. '260px'). Recommended for KGantt and KTreeView to guarantee stable column sizing and prevent layout shifts during timeline zooming.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
