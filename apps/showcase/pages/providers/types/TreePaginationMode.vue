<template lang="pug">
h1 TreePaginationMode Type
p.api-description Limits queries controlling paginated rendering to specifically `root` isolated nodes or generically across `all` expanded tree nodes automatically.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Type Execution Logic
					p 
						| Muted by default to scaling all, used internally on 
						NuxtLink(to="/providers/data/tree-server-side") Tree Server DataProviders
						|  explicitely indicating what depths queries compute bounds across securely.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Pagination Mode Types
						p.api-description Valid calculation scopes natively accepted globally
						table.api-table
							thead
								tr
									th Value
									th Description
							tbody
								tr
									td 'all'
									td The entire list of open nodes and their matching root wrappers.
								tr
									td 'root'
									td The absolute highest level domain objects solely avoiding nested pagination fragmentation.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
