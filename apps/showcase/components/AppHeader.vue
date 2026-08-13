<template lang="pug">
header.app-header
	KGrid(align="center" justify="space-between")
		KGrid(align="center" gap="10px").header-navigation
			NuxtLink.header-link(to="/" :class="{ active: isCurrentSection('home') }") Home
			NuxtLink.header-link(to="/components" :class="{ active: isCurrentSection('components') }") Components
			NuxtLink.header-link(to="/blocks" :class="{ active: isCurrentSection('blocks') }") Blocks
			NuxtLink.header-link(to="/presetting" :class="{ active: isCurrentSection('presetting') }") Presetting
			NuxtLink.header-link(to="/providers" :class="{ active: isCurrentSection('providers') }") Providers
			NuxtLink.header-link(to="/community" :class="{ active: isCurrentSection('community') }") Community
			NuxtLink.header-link(to="/developers" :class="{ active: isCurrentSection('developers') }") Developers
		KCombobox.preset-combobox(v-model="activePreset" :dataProvider="presetDP" labelField="name" closeOnSelect)
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue'
import { usePresetResolver } from '@katlux/toolkit/utils/PresetResolver'
import { CFlatClientDataProvider } from '@katlux/providers'

const appConfig = useAppConfig()
const presetList = appConfig.katluxToolkit.presetList

const activePreset = ref(
	presetList.find(t => JSON.stringify(t.value) === JSON.stringify(appConfig.katluxToolkit.activePreset)) || presetList[0]
)

const presetDP = new CFlatClientDataProvider()
presetDP.setData(presetList)

const resolver = usePresetResolver()

const presetCookie = useCookie('katlux-active-preset', {
	maxAge: 60 * 60 * 24 * 365,
	path: '/'
})

watch(activePreset, (newVal) => {
	if (newVal && typeof newVal === 'object') {
		const val = newVal.value
		if (JSON.stringify(appConfig.katluxToolkit.activePreset) !== JSON.stringify(val)) {
			appConfig.katluxToolkit.activePreset = val
			if (resolver && typeof resolver.setActivePreset === 'function') {
				resolver.setActivePreset(val)
			}
			presetCookie.value = typeof val === 'string' ? val : JSON.stringify(val)
		}
	}
})

const route = useRoute()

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
					color: var(--primary-500);
					font-weight: 600;
				}
			}
		}

		.preset-combobox {
			width: 200px;
			min-width: 200px;
			flex: 0 0 auto !important;
		}

		> * {
			height: 100%;
		}
	}
</style>
