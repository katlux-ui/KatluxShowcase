<template lang="pug">
h1 KMultiTabsTab Interface
p.api-description Defines structural tab metadata containing fields, title, and optional dynamic component rendering.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Details
					p KMultiTabsTab objects are used within KMultiTabs groups to specify tab content, titles, and behavior.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Properties
						p.api-description Properties accepted by a KMultiTabsTab object.
						table.api-table
							thead
								tr
									th Property
									th Type
									th Description
							tbody
								tr
									td id
									td string
									td Unique identifier for the tab.
								tr
									td title
									td string
									td Tab header button label text.
								tr
									td slotName?
									td string
									td Custom slot name override.
								tr
									td component?
									td any
									td Dynamic Vue component to render inside the tab content pane.
								tr
									td props?
									td Record&lt;string, any&gt;
									td Key-value map of props to pass to the dynamic component.
								tr
									td isOpen?
									td boolean
									td Controls whether this tab is active within its group.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
