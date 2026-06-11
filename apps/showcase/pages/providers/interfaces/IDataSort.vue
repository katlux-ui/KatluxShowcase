<template lang="pug">
h1 IDataSort Interface
p.api-description Defines exact internal sorting mapping directions handling server-side string serialization and client local data sorting execution safely.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Sorting Definitions
					p Mapped as an array grouping execution sorting fields safely tracking multiple dimensions naturally globally.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Properties
						p.api-description IDataSort mapped values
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
									td Map directly onto the `TDataRow` key identifier natively explicitly evaluating data correctly
								tr
									td direction
									td 'asc' | 'desc'
									td Literal mapping direction natively explicitly sorting safely globally
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
