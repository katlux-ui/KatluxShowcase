<template lang="pug">
header.app-header
	.header-container
		.header-left
			button.hamburger-btn(@click="toggleMobileMenu" :aria-label="t('Toggle navigation')" :class="{ active: isMobileOpen }")
				span.hamburger-bar
				span.hamburger-bar
				span.hamburger-bar
			NuxtLink.brand-link(to="/" :aria-label="t('Katlux Home')")
				KatluxLogo.brand-logo-full(variant="full" size="md")
				KatluxLogo.brand-logo-icon(variant="icon" size="md")
			nav.header-navigation
				NuxtLink.header-link(to="/" :class="{ active: isCurrentSection('home') }") Home
				NuxtLink.header-link(to="/components" :class="{ active: isCurrentSection('components') }") Components
				NuxtLink.header-link(to="/blocks" :class="{ active: isCurrentSection('blocks') }") Blocks
				NuxtLink.header-link(to="/presetting" :class="{ active: isCurrentSection('presetting') }") Presetting
				NuxtLink.header-link(to="/providers" :class="{ active: isCurrentSection('providers') }") Providers
				NuxtLink.header-link(to="/mcp" :class="{ active: isCurrentSection('mcp') }") MCP
				NuxtLink.header-link(to="/community" :class="{ active: isCurrentSection('community') }") Community
				NuxtLink.header-link(to="/developers" :class="{ active: isCurrentSection('developers') }") Developers
		.header-right
			KCombobox.preset-combobox(:modelValue="activePreset" @update:modelValue="onPresetSelect" :dataProvider="presetDP" labelField="name" closeOnSelect :aria-label="t('Select theme preset')")

	Teleport(to="body")
		Transition(name="fade")
			.mobile-drawer(v-if="isMobileOpen" @click.self="isMobileOpen = false")
				.mobile-drawer-header
					NuxtLink.mobile-brand-link(to="/" :aria-label="t('Katlux Home')" @click="isMobileOpen = false")
						KatluxLogo(variant="full" size="md")
				nav.mobile-navigation
					NuxtLink.mobile-link(to="/" :class="{ active: isCurrentSection('home') }" @click="isMobileOpen = false") Home
					NuxtLink.mobile-link(to="/components" :class="{ active: isCurrentSection('components') }" @click="isMobileOpen = false") Components
					NuxtLink.mobile-link(to="/blocks" :class="{ active: isCurrentSection('blocks') }" @click="isMobileOpen = false") Blocks
					NuxtLink.mobile-link(to="/presetting" :class="{ active: isCurrentSection('presetting') }" @click="isMobileOpen = false") Presetting
					NuxtLink.mobile-link(to="/providers" :class="{ active: isCurrentSection('providers') }" @click="isMobileOpen = false") Providers
					NuxtLink.mobile-link(to="/mcp" :class="{ active: isCurrentSection('mcp') }" @click="isMobileOpen = false") MCP
					NuxtLink.mobile-link(to="/community" :class="{ active: isCurrentSection('community') }" @click="isMobileOpen = false") Community
					NuxtLink.mobile-link(to="/developers" :class="{ active: isCurrentSection('developers') }" @click="isMobileOpen = false") Developers
</template>

<script lang="ts" setup>
import { ref, watch, type Ref } from 'vue'
import { usePresetResolver } from '#toolkit/utils/PresetResolver'
import { CFlatClientDataProvider } from '@katlux/providers'

type TPresetOption = {
	name: string
	value: string | string[]
}

interface IKatluxAppConfig {
	katluxToolkit?: {
		presetList?: TPresetOption[]
		activePreset?: string | string[]
	}
}

const nuxtApp = typeof useNuxtApp === 'function' ? useNuxtApp() : null
const nuxtTranslator = (nuxtApp as { $t?: (key: string) => string } | null)?.$t
const t = (key: string) => (typeof nuxtTranslator === 'function' ? nuxtTranslator(key) : key)

const appConfig = useAppConfig() as IKatluxAppConfig
const presetList: TPresetOption[] = appConfig?.katluxToolkit?.presetList || []

const resolver = usePresetResolver()
const presetCookie = useCookie<string | null>('katlux-active-preset', {
	maxAge: 60 * 60 * 24 * 365,
	path: '/'
})

let activePresetState: Ref<string | string[]> | null = null
try {
	activePresetState = useState<string | string[]>('katlux-active-preset-state')
} catch {
	// Outside active Nuxt context
}

const parseCookieValue = (val: unknown): unknown => {
	if (!val) return null
	try {
		return (typeof val === 'string' && (val.startsWith('[') || val.startsWith('{'))) ? JSON.parse(val) : val
	} catch {
		return val
	}
}

const cookieVal = parseCookieValue(presetCookie.value)
const initialPresetVal = activePresetState?.value ?? cookieVal ?? (typeof resolver?.getActivePreset === 'function' ? resolver.getActivePreset() : null) ?? appConfig?.katluxToolkit?.activePreset

const activePreset = ref<TPresetOption | undefined>(
	presetList.find((item: TPresetOption) => JSON.stringify(item.value) === JSON.stringify(initialPresetVal)) || presetList[0]
)

const onPresetSelect = (val: unknown) => {
	if (val && typeof val === 'object' && 'value' in val) {
		activePreset.value = val as TPresetOption
	}
}

if (activePresetState) {
	watch(activePresetState, (newVal) => {
		if (newVal) {
			const match = presetList.find((item: TPresetOption) => JSON.stringify(item.value) === JSON.stringify(newVal))
			if (match && JSON.stringify(activePreset.value?.value) !== JSON.stringify(match.value)) {
				activePreset.value = match
			}
		}
	})
}

const presetDP = new CFlatClientDataProvider()
presetDP.setData(presetList)

watch(activePreset, (newVal) => {
	if (newVal && typeof newVal === 'object') {
		const val = newVal.value
		if (activePresetState && JSON.stringify(activePresetState.value) !== JSON.stringify(val)) {
			activePresetState.value = val
		}
		if (appConfig?.katluxToolkit && JSON.stringify(appConfig.katluxToolkit.activePreset) !== JSON.stringify(val)) {
			appConfig.katluxToolkit.activePreset = val
		}
		if (resolver && typeof resolver.setActivePreset === 'function') {
			resolver.setActivePreset(val)
		}
		presetCookie.value = typeof val === 'string' ? val : JSON.stringify(val)
	}
})

const route = useRoute()
const isMobileOpen = ref(false)

function toggleMobileMenu() {
	isMobileOpen.value = !isMobileOpen.value
}

watch(() => route.path, () => {
	isMobileOpen.value = false
})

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
		z-index: 20;
		position: sticky;
		top: 0;
		width: 100%;
		background-color: var(--layout-header-bg);
		padding: 0 20px;
		box-sizing: border-box;
		border-bottom: 1px solid var(--border-color-medium);

		.header-container {
			display: flex;
			align-items: center;
			justify-content: space-between;
			height: 100%;
			width: 100%;
		}

		.header-left {
			display: flex;
			align-items: center;
			height: 100%;
			gap: 12px;

			.brand-link {
				display: flex;
				align-items: center;
				text-decoration: none;
				color: var(--font-color-primary);
				margin-right: 12px;
				flex-shrink: 0;

				.brand-logo-icon {
					display: none;
				}

				.brand-logo-full {
					display: inline-flex;
				}

				@media (max-width: 640px) {
					.brand-logo-full {
						display: none;
					}
					.brand-logo-icon {
						display: inline-flex;
					}
				}
			}
		}

		.header-right {
			display: flex;
			align-items: center;
		}

		.hamburger-btn {
			display: none;
			flex-direction: column;
			justify-content: space-between;
			width: 24px;
			height: 18px;
			background: transparent;
			border: none;
			cursor: pointer;
			padding: 0;
			outline: none;

			.hamburger-bar {
				width: 100%;
				height: 2px;
				background-color: var(--font-color-primary);
				border-radius: 2px;
				transition: all 0.3s ease;
			}

			&.active {
				.hamburger-bar:nth-child(1) {
					transform: translateY(8px) rotate(45deg);
				}
				.hamburger-bar:nth-child(2) {
					opacity: 0;
				}
				.hamburger-bar:nth-child(3) {
					transform: translateY(-8px) rotate(-45deg);
				}
			}
		}

		.header-navigation {
			display: flex;
			align-items: center;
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
					color: var(--link-color, #1565c0);
					font-weight: 600;
				}
			}
		}

		.preset-combobox {
			width: 200px;
			min-width: 160px;
			flex: 0 0 auto !important;
		}

		@media (max-width: 900px) {
			padding: 0 12px;

			.hamburger-btn {
				display: flex;
			}

			.header-navigation {
				display: none;
			}

			.preset-combobox {
				width: 150px;
				min-width: 120px;
			}
		}

		@media (max-width: 480px) {
			.preset-combobox {
				width: 120px;
				min-width: 100px;
			}
		}
	}

	.mobile-drawer {
		position: fixed;
		top: var(--layout-header-height);
		left: 0;
		right: 0;
		bottom: 0;
		background-color: var(--layout-sidebar-bg);
		z-index: 999;
		padding: 20px;
		box-sizing: border-box;
		overflow-y: auto;
		border-top: 1px solid var(--border-color-medium);


		.mobile-drawer-header {
			display: flex;
			align-items: center;
			padding-bottom: 16px;
			margin-bottom: 16px;
			border-bottom: 1px solid var(--border-color-medium);

			.mobile-brand-link {
				text-decoration: none;
				color: var(--font-color-primary);
				display: inline-flex;
				align-items: center;
			}
		}

		.mobile-navigation {
			display: flex;
			flex-direction: column;
			gap: 8px;

			.mobile-link {
				text-decoration: none;
				color: var(--font-color-primary);
				font-size: 1.1rem;
				padding: 12px 16px;
				border-radius: 8px;
				transition: background-color 0.2s, color 0.2s;

				&:hover {
					background-color: var(--border-color-light);
					color: var(--font-color-heading);
				}

				&.active {
					color: var(--primary-500);
					font-weight: 600;
					background-color: var(--border-color-light);
				}
			}
		}
	}

	.fade-enter-active,
	.fade-leave-active {
		transition: opacity 0.2s ease;
	}

	.fade-enter-from,
	.fade-leave-to {
		opacity: 0;
	}
</style>
