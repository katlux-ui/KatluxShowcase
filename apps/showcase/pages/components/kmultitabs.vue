<template lang="pug">
h1 KMultiTabs
p.api-description Use the KMultiTabs component to manage complex layouts involving multiple tabs and split screens dynamically.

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
					KMultiTabs.multi-tabs-wrapper(ref="workspaceRef" v-model="groups")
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
						KMultiTabs(ref="workspaceRef" v-model="groups")
							template(#tab-1="{ tab }")
								h2 User Profile
							template(#tab-2="{ tab }")
								h2 Settings

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) KMultiTabs Attributes
				p.api-description Configure the KMultiTabs behavior and internal state using v-model.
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
								NuxtLink(to="/components/interfaces/KMultiTabsGroup") KMultiTabsGroup[]
							td -
							td Provides the active groupings of tabs. Each group represents a vertical pane.
			
			KPanel.methods-panel
				template(#header) Component Methods
				p.api-description You can use template refs to interact with the KMultiTabs programmatically.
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
								NuxtLink(to="/components/interfaces/KMultiTabsTab") KMultiTabsTab
								| , groupId?: string)
							td Opens a new tab within the specified group (or defaults to the first group).
						tr
							td splitScreen
							td
								| (initialTab?: 
								NuxtLink(to="/components/interfaces/KMultiTabsTab") KMultiTabsTab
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
	workspaceRef.value?.splitScreen()
}

const addTabToFirst = () => {
	const nextIndex = (groups.value[0]?.tabs.length || 0) + 1
	workspaceRef.value?.addTab({
		id: `tab-${Date.now()}`,
		title: `Tab ${nextIndex}`,
		isOpen: true
	})
}

const addTabToLast = () => {
	const lastGroup = groups.value[groups.value.length - 1]
	if (!lastGroup) return
	const nextIndex = lastGroup.tabs.length + 1
	workspaceRef.value?.addTab({
		id: `tab-${Date.now()}`,
		title: `Split Tab ${nextIndex}`,
		isOpen: true
	}, lastGroup.id)
}

const closeLastSplit = () => {
	if (groups.value.length <= 1) return
	const lastGroup = groups.value[groups.value.length - 1]
	workspaceRef.value?.closeSplit(lastGroup.id)
}
</script>

<style lang="scss" scoped>
.showcase-grid-container {
	height: 350px;
	border: 1px solid var(--border-color, #e2e8f0);
	border-radius: 6px;
	overflow: hidden;
}

.action-bar {
	padding: 8px;
	background: var(--bg-surface-secondary, #f8fafc);
	border-bottom: 1px solid var(--border-color, #e2e8f0);
}

.ml-10 {
	margin-left: 10px;
}

.multi-tabs-wrapper {
	height: 100%;
	flex: 1;
}

.empty-pane {
	display: flex;
	align-items: center;
	justify-content: center;
	height: 100%;
	color: var(--text-muted, #94a3b8);
	font-style: italic;
}
</style>
