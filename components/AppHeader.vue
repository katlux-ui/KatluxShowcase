<template lang="pug">
header.app-header
	UIGrid(align="center" justify="space-between")
		UIGrid(align="center" gap="10px").header-navigation
			NuxtLink.header-link(to="/" :class="{ active: isCurrentSection('home') }") Home
			NuxtLink.header-link(to="/components" :class="{ active: isCurrentSection('components') }") Components
			NuxtLink.header-link(to="/templating" :class="{ active: isCurrentSection('templating') }") Templating
			NuxtLink.header-link(to="/providers" :class="{ active: isCurrentSection('providers') }") Providers
			NuxtLink.header-link(to="/internationalization" :class="{ active: isCurrentSection('internationalization') }") Internationalization
			NuxtLink.header-link(to="/community" :class="{ active: isCurrentSection('community') }") Community
			NuxtLink.header-link(to="/developers" :class="{ active: isCurrentSection('developers') }") Developers
		UICombobox(v-model="activeTemplate" :dataProvider="templateDP" labelField="name" closeOnSelect)
</template>

<script lang="ts" setup>
import { useTemplateResolver } from '@nui/toolkit/utils/TemplateResolver'
import { CFlatClientDataProvider } from '@nui/providers/services/DataProvider/CFlatClientDataProvider'

const appConfig = useAppConfig()
const templateList = appConfig.nuitoolkit.templateList

// Initialize as an object to match DataProvider items
const activeTemplate = ref(templateList.find(t => t.value === appConfig.nuitoolkit.activeTemplate))

const templateDP = new CFlatClientDataProvider()
templateDP.setData(templateList)

const resolver = useTemplateResolver()

// Use cookie for persistence (SSR compatible)
// This works on both server and client, preventing hydration mismatch
const templateCookie = useCookie('nui-active-template', {
	maxAge: 60 * 60 * 24 * 365, // 1 year
	path: '/'
})

// Sync cookie with active template state
watch(activeTemplate, (newVal) => {
	if (newVal && typeof newVal === 'object') {
		const templateName = newVal.value as string
		// Only update if it's actually different to avoid redundant triggers
		if (appConfig.nuitoolkit.activeTemplate !== templateName) {
			appConfig.nuitoolkit.activeTemplate = templateName
			resolver.setActiveTemplate(templateName)
			templateCookie.value = templateName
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
		border-bottom: 1px solid var(--border-color-medium);

		.header-navigation {
			height: 100%;
			
			.header-link {
				text-decoration: none;
				color: var(--font-color-primary);
				font-size: var(--font-size-body);
				padding: 0 10px;
				display: flex;
				align-items: center;
				height: 100%;
				transition: color 0.2s;

				&:hover {
					color: var(--font-color-heading);
				}

				&.active {
					color: var(--color-primary-500);
					font-weight: 600;
				}
			}
		}

		> * {
			height: 100%;
		}
	}
</style>
