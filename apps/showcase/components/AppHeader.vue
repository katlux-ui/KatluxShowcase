<template lang="pug">
header.app-header
	KGrid(align="center" justify="space-between")
		KGrid(align="center" gap="10px").header-navigation
			NuxtLink.header-link(to="/" :class="{ active: isCurrentSection('home') }") Home
			NuxtLink.header-link(to="/components" :class="{ active: isCurrentSection('components') }") Components
			NuxtLink.header-link(to="/blocks" :class="{ active: isCurrentSection('blocks') }") Blocks
			NuxtLink.header-link(to="/presetting" :class="{ active: isCurrentSection('presetting') }") Presetting
			NuxtLink.header-link(to="/providers" :class="{ active: isCurrentSection('providers') }") Providers
			NuxtLink.header-link(to="/internationalization" :class="{ active: isCurrentSection('internationalization') }") Internationalization
			NuxtLink.header-link(to="/community" :class="{ active: isCurrentSection('community') }") Community
			NuxtLink.header-link(to="/developers" :class="{ active: isCurrentSection('developers') }") Developers
		KCombobox.preset-combobox(v-model="activePreset" :dataProvider="presetDP" labelField="name" closeOnSelect)
</template>

<script lang="ts" setup>
import { usePresetResolver } from '@katlux/toolkit/utils/PresetResolver'
import { CFlatClientDataProvider } from '@katlux/providers'

const appConfig = useAppConfig()
const presetList = appConfig.katluxToolkit.presetList

// Initialize as an object to match DataProvider items
const activePreset = ref(presetList.find(t => t.value === appConfig.katluxToolkit.activePreset))

const presetDP = new CFlatClientDataProvider()
presetDP.setData(presetList)

const resolver = usePresetResolver()

// Use cookie for persistence (SSR compatible)
// This works on both server and client, preventing hydration mismatch
const presetCookie = useCookie('katlux-active-preset', {
	maxAge: 60 * 60 * 24 * 365, // 1 year
	path: '/'
})

// Sync cookie with active preset state
watch(activePreset, (newVal) => {
	if (newVal && typeof newVal === 'object') {
		const presetName = newVal.value as string
		// Only update if it's actually different to avoid redundant triggers
		if (appConfig.katluxToolkit.activePreset !== presetName) {
			appConfig.katluxToolkit.activePreset = presetName
			resolver.setActivePreset(presetName)
			presetCookie.value = presetName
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

		.preset-combobox {
			min-width: 200px;
			flex: 0;
		}

		> * {
			height: 100%;
		}
	}
</style>
