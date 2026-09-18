<template lang="pug">
h1 MultiTabs
p.api-description Use the MultiTabs component to manage complex layouts involving multiple tabs and split screens dynamically.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Dynamic Split Screen Layout")
			template(#showcase)
				KGrid.showcase-grid-container(columns="1")
					KGrid.action-bar(direction="row" :flexChild="false")
						KButton(@click="openSplit" type="primary") Split Screen
						KButton.ml-10(@click="addTabToFirst") Add Tab
						KButton.ml-10(v-if="groups.length > 1" @click="addTabToLast") Add to Split
						KButton.ml-10(v-if="groups.length > 1" @click="closeLastSplit" type="danger") Close Split
					MultiTabs.multi-tabs-wrapper(ref="workspaceRef" v-model="groups")
						template(#tab-1="{ tab }")
							h2 User Profile
							p Content for user profile goes here...
						template(#tab-2="{ tab }")
							h2 Settings
							p Configuration options are displayed here.
						template(#tab-3="{ tab }")
							h2 Preview
							p Side by side preview screen content.
						
						template(#empty)
							.empty-pane
								p Click "Add Tab" to open a view in this pane.

			template(#code)
				CodeBlock
					pre.
						MultiTabs(ref="workspaceRef" v-model="groups")
							template(#tab-1="{ tab }")
								h2 User Profile
							template(#tab-2="{ tab }")
								h2 Settings

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) MultiTabs Attributes
				p.api-description Configure the MultiTabs behavior and internal state using v-model.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td modelValue
							td
								NuxtLink(to="/components/interfaces/MultiTabsGroup") MultiTabsGroup[]
							td -
							td Provides the active groupings of tabs. Each group represents a vertical pane.
			
			KPanel.methods-panel
				template(#header) Component Methods
				p.api-description You can use template refs to interact with the MultiTabs programmatically.
				table.api-table
					thead
						tr
							th Name
							th Arguments
							th Description
					tbody
						tr
							td addTab
							td
								| (tab: 
								NuxtLink(to="/components/interfaces/MultiTabsTab") MultiTabsTab
								| , groupId?: string)
							td Opens a new tab within the specified group (or defaults to the first group).
						tr
							td splitScreen
							td
								| (initialTab?: 
								NuxtLink(to="/components/interfaces/MultiTabsTab") MultiTabsTab
								| )
							td Creates a new vertical pane to the right, optionally initializing it with a tab.
						tr
							td closeSplit
							td (groupId: string)
							td Closes the specified split screen pane.
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const workspaceRef = ref()

const groups = ref([
	{
		id: 'pane-1',
		tabs: [
			{ id: 'tab-1', title: 'Profile', isOpen: true },
			{ id: 'tab-2', title: 'Settings', isOpen: false }
		]
	}
])

const openSplit = () => {
	workspaceRef.value?.splitScreen({ id: 'tab-3', title: 'Preview' })
}

const addTabToFirst = () => {
	const firstGroupId = groups.value[0]?.id
	workspaceRef.value?.addTab({ id: `tab-${Date.now()}`, title: 'New Tab' }, firstGroupId)
}

const addTabToLast = () => {
	if (groups.value.length > 1) {
		const lastGroupId = groups.value[groups.value.length - 1].id
		workspaceRef.value?.addTab({ id: `tab-${Date.now()}`, title: 'New Split Tab' }, lastGroupId)
	}
}

const closeLastSplit = () => {
	if (groups.value.length > 1) {
		workspaceRef.value?.closeSplit(groups.value[groups.value.length - 1].id)
	}
}
</script>

<style lang="scss" scoped>
.methods-panel {
	margin-top: 15px;
}
</style>
