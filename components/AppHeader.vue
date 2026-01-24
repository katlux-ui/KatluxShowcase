<template lang="pug">
header.app-header
	UIGrid(align="center" justify="space-between")
		UIGrid(align="center" gap="10px").header-navigation
			UIButton(size="small" type="light" :isLink="true" :disabled="isCurrentSection('home')" @click="navigateToPath('/')") Home
			UIButton(size="small" type="light" :isLink="true" :disabled="isCurrentSection('components')" @click="navigateToPath('/components')") Components
			UIButton(size="small" type="light" :isLink="true" :disabled="isCurrentSection('templating')" @click="navigateToPath('/templating')") Templating
			UIButton(size="small" type="light" :isLink="true" :disabled="isCurrentSection('providers')" @click="navigateToPath('/providers')") Providers
			UIButton(size="small" type="light" :isLink="true" :disabled="isCurrentSection('internationalization')" @click="navigateToPath('/internationalization')") Internationalization
			UIButton(size="small" type="light" :isLink="true" :disabled="isCurrentSection('community')" @click="navigateToPath('/community')") Community
			UIButton(size="small" type="light" :isLink="true" :disabled="isCurrentSection('developers')" @click="navigateToPath('/developers')") Developers
		UICombobox(v-model="activeTemplate" :dataProvider="templateDP" labelField="name" closeOnSelect)
</template>

<script lang="ts" setup>
import { useTemplateResolver } from '@nui/toolkit/utils/TemplateResolver'
import { CClientSideDataProvider } from '@nui/providers/services/DataProvider/CClientSideDataProvider'

const appConfig = useAppConfig()
const templateList = appConfig.nuitoolkit.templateList

// Initialize as an object to match DataProvider items
const activeTemplate = ref(templateList.find(t => t.value === appConfig.nuitoolkit.activeTemplate))

const templateDP = new CClientSideDataProvider()
templateDP.setData(templateList)

const resolver = useTemplateResolver()

import { CacheProviderFactory } from '@nui/providers/services/CacheProvider/CacheProviderFactory'
import { ECacheStrategy } from '@nui/providers/services/types'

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

const route = useRoute()

function navigateToPath(path: string) {
	navigateTo(path)
}

function isCurrentSection(section: string) {
	if (section === 'home') {
		return route.path === '/' || route.path.startsWith('/home')
	}
	return route.path.startsWith(`/${section}`)
}
</script>
<style lang="scss">
	.app-header {
		height: var(--layout-header-height);
		z-index: 2;
		position: sticky;
		top: 0;
		min-width: 100%;
		background-color: var(--layout-header-bg);
		padding: 0 20px;
		box-sizing: border-box;
		height: var(--layout-header-height);

		.header-navigation {
			height: 100%;
		}

		> * {
			height: 100%;
		}
	}
</style>
