<template lang="pug">
h1 KMultiTabsGroup Interface
p.api-description Defines structural group metadata containing pane identification and nested tab elements.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Details
					p KMultiTabsGroup represents a single vertical split-screen pane, containing a collection of tabs.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Properties
						p.api-description Properties accepted by a KMultiTabsGroup object.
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
									td Unique identifier for the split-screen pane group.
								tr
									td tabs
									td
										NuxtLink(to="/components/interfaces/KMultiTabsTab") KMultiTabsTab[]
									td List of tabs in this specific pane.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
