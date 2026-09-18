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
						  KTabItem(title="Advanced")
						    p Advanced section

		ShowcaseViewer(title="Two-Way Binding (v-model)")
			template(#showcase)
				KGrid(direction="column" gap="md")
					KGrid(direction="row" gap="sm")
						KButton(size="small" :type="activeTab === 'overview' ? 'primary' : 'default'" @click="activeTab = 'overview'") Overview
						KButton(size="small" :type="activeTab === 'analytics' ? 'primary' : 'default'" @click="activeTab = 'analytics'") Analytics
						KButton(size="small" :type="activeTab === 'reports' ? 'primary' : 'default'" @click="activeTab = 'reports'") Reports
					p Current Active Tab: 
						strong {{ activeTab }}
					KTabs(v-model="activeTab")
						KTabItem(title="Overview" value="overview")
							p Overview dashboard summary metrics.
						KTabItem(title="Analytics" value="analytics")
							p Real-time performance and user session analytics.
						KTabItem(title="Reports" value="reports")
							p Exportable financial and activity reports.
			template(#code)
				CodeBlock
					pre.
						const activeTab = ref('overview')

						KTabs(v-model="activeTab")
						  KTabItem(title="Overview" value="overview")
						    p Overview content
						  KTabItem(title="Analytics" value="analytics")
						    p Analytics content
						  KTabItem(title="Reports" value="reports")
						    p Reports content

	KTabItem(title="API Reference")
		KGrid(direction="column" gap="lg")
			KPanel
				template(#header) KTabs Attributes
				p.api-description Configure the tab container component using these props.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td modelValue (v-model)
							td number | string
							td undefined
							td Active tab identifier (value, name, title, or 0-based index) for two-way binding.
						tr
							td activeTab (v-model:activeTab)
							td number | string
							td undefined
							td Explicit named property for two-way binding.

			KPanel
				template(#header) KTabs Events
				p.api-description Events emitted by the KTabs container.
				table.api-table
					thead
						tr
							th Name
							th Payload
							th Description
					tbody
						tr
							td update:modelValue
							td number | string
							td Emitted when the active tab changes (for v-model).
						tr
							td update:activeTab
							td number | string
							td Emitted when the active tab changes (for v-model:activeTab).
						tr
							td change
							td number | string
							td Emitted when the active tab is selected or switched.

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
							td Required. The text displayed on the tab button.
						tr
							td isOpen
							td boolean
							td false
							td Whether this tab is opened by default in uncontrolled mode.
						tr
							td value
							td string | number
							td undefined
							td Custom identifier value emitted when tab is selected.
						tr
							td name
							td string
							td undefined
							td Optional identifier name for tab matching.
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const setting = ref('on')
const activeTab = ref('overview')
</script>

<style lang="scss" scoped>
</style>

