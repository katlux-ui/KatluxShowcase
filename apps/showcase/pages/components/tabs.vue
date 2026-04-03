<template lang="pug">
h1 Tabs
p.api-description Use the KTabs component to organize content into separate views where only one view can be visible at a time.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Tabbed Content Navigation")
			template(#showcase)
				KTabs
					KTabItem(title="Profile" :isOpen="true")
						p This is the Profile tab content.
						p You can place any components or text inside a tab.
					KTabItem(title="Settings")
						p This is the Settings tab content.
						KGrid(direction="column")
							KRadiobox(v-model="setting" value="on") On
							KRadiobox(v-model="setting" value="off") Off
					KTabItem(title="Advanced")
						p This is an advanced section.
						KButton(type="danger") Delete Account
			template(#code)
				CodeBlock
					pre.
						KTabs
						  KTabItem(title="Profile" :isOpen="true")
						    p Profile content
						  KTabItem(title="Settings")
						    p Settings content
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) KTabItem Attributes
						p.api-description Configure individual tabs using these attributes on the KTabItem component.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td title
									td string
									td -
									td Required. The text displayed on the tab button
								tr
									td isOpen
									td boolean
									td false
									td Whether this tab is opened by default
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const setting = ref('on')
</script>

<style lang="scss" scoped>
</style>
