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

import { CacheProviderFactory } from '../components/NUIToolkit/services/CacheProvider/CacheProviderFactory'
import { ECacheStrategy } from '../components/NUIToolkit/services/types'

const cache = CacheProviderFactory.getProvider(ECacheStrategy.LocalStorage)

onMounted(async () => {
	if (cache) {
		const storedTemplate = await cache.get<string>('activeTemplate')
		if (storedTemplate) {
			const found = templateList.find(t => t.value === storedTemplate)
			if (found) {
				activeTemplate.value = found
				appConfig.nuitoolkit.activeTemplate = storedTemplate
				resolver.setActiveTemplate(storedTemplate)
			}
		}
	}
})

watch(activeTemplate, (newVal) => {
	if (newVal && typeof newVal === 'object') {
		const templateName = newVal.value as string
		// Only update if it's actually different to avoid redundant triggers
		if (appConfig.nuitoolkit.activeTemplate !== templateName) {
			appConfig.nuitoolkit.activeTemplate = templateName
			resolver.setActiveTemplate(templateName)

			if (cache) {
				const dayInMs = 24 * 60 * 60 * 1000
				cache.set('activeTemplate', templateName, 30 * dayInMs)
			}
		}
	}
})
</script>
<style lang="scss">
	.app-header {
		min-width: 100%;
		background-color: var(--layout-header-bg);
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
				color: var(--font-color-light);
				font-weight: var(--font-weight-medium);
				text-decoration: none;
				&:hover {
					text-decoration: underline;
				}
			}
		}
	}
</style>
