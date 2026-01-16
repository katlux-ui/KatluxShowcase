<template lang="pug">
header.app-header
	UIGrid(align="center" justify="space-between")
		menu
			li
				a(href="/") Home
			li
				a(href="/components") Components
			li
				a(href="/providers") Providers
			li
				a(href="/templates") Templates
		UICombobox(v-model="activeTemplate" :dataProvider="templateDP" labelField="name" closeOnSelect)
</template>

<script lang="ts" setup>
import { useTemplateResolver } from '../components/NUIToolkit/utils/TemplateResolver'
import { CClientSideDataProvider } from '../components/NUIToolkit/services/DataProvider/CClientSideDataProvider'

const appConfig = useAppConfig()
const templateList = appConfig.nuitoolkit.templateList

// Initialize as an object to match DataProvider items
const activeTemplate = ref(templateList.find(t => t.value === appConfig.nuitoolkit.activeTemplate))

const templateDP = new CClientSideDataProvider()
templateDP.setData(templateList)

const resolver = useTemplateResolver()

watch(activeTemplate, (newVal) => {
	if (newVal && typeof newVal === 'object') {
		const templateName = newVal.value as string
		// Only update if it's actually different to avoid redundant triggers
		if (appConfig.nuitoolkit.activeTemplate !== templateName) {
			appConfig.nuitoolkit.activeTemplate = templateName
			resolver.setActiveTemplate(templateName)
		}
	}
})
</script>
<style lang="scss">
	.app-header {
		min-width: 100%;
		background-color: $background-color-dark;
		padding: 10px;
		box-sizing: border-box;

		menu {
			list-style-type: none;
			padding: 0px;
			margin: 0px;
			display: flex;
			flex-direction: row;
			flex-wrap: nowrap;
			align-content: center;
			justify-content: flex-start;
			align-items: center;
			gap: 10px;

			li a {
				color: white;
				text-decoration: none;
				&:hover {
					text-decoration: underline;
				}
			}
		}
	}
</style>
