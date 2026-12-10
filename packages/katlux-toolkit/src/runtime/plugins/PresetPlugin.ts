import { defineNuxtPlugin, useHead, useAppConfig, useState } from '#app'
import { ref, watch } from 'vue'
import type { IKatluxToolkitPresetConfig } from '@katlux/toolkit/types'
import { PresetResolver } from '../utils/PresetResolver'

/**
 * Katlux Preset Plugin
 * 
 * This plugin initializes the preset system on app startup:
 * - Creates the PresetResolver singleton per-request
 * - Discovers available presets
 * - Provides global preset utilities with SSR request isolation
 */
export default defineNuxtPlugin((nuxtApp) => {
	// Initialize the preset resolver (per request for SSR safety)
	const resolver = new PresetResolver()
	const appConfig = useAppConfig()
	const activePresetState = useState<string | string[]>('katlux-active-preset-state', () => resolver.getActivePreset())

	// Ensure appConfig stays synchronized with resolved initial preset (from cookie/SSR)
	if (appConfig?.katluxToolkit && activePresetState.value) {
		(appConfig.katluxToolkit as IKatluxToolkitPresetConfig).activePreset = activePresetState.value
	}

	// Derive the active preset string (join preset stack into space-separated string for [data-preset~="..."])
	const resolvePresetString = (val: string | string[]): string => {
		const list = Array.isArray(val) ? val : (val ? [val] : [])
		const set = new Set<string>()
		set.add('default')
		for (const item of list) {
			if (item) set.add(item)
		}
		return Array.from(set).join(' ')
	}

	// Reactive data-preset value — updated imperatively to avoid calling useHead in callbacks
	const currentPreset = ref(resolvePresetString(activePresetState.value))

	// Call useHead once in the synchronous plugin scope with a reactive ref
	useHead({
		htmlAttrs: {
			'data-preset': currentPreset
		}
	})

	// Watch for changes in activePresetState at runtime (e.g. from a theme/preset switcher)
	watch(activePresetState, (newPreset) => {
		if (newPreset) {
			currentPreset.value = resolvePresetString(newPreset)
			if (appConfig?.katluxToolkit && JSON.stringify(appConfig.katluxToolkit.activePreset) !== JSON.stringify(newPreset)) {
				(appConfig.katluxToolkit as IKatluxToolkitPresetConfig).activePreset = newPreset
			}
			nuxtApp.runWithContext(() => {
				resolver.setActivePreset(newPreset)
			})
		}
	})

	if (appConfig?.katluxToolkit) {
		watch(() => (appConfig.katluxToolkit as IKatluxToolkitPresetConfig | undefined)?.activePreset, (newPreset) => {
			if (newPreset) {
				currentPreset.value = resolvePresetString(newPreset)
				if (JSON.stringify(activePresetState.value) !== JSON.stringify(newPreset)) {
					activePresetState.value = newPreset
				}
				nuxtApp.runWithContext(() => {
					resolver.setActivePreset(newPreset)
				})
			}
		})
	}

	// Provide the resolver to the app (single provide statement)
	nuxtApp.provide('presetResolver', resolver)

	// In development mode, set up HMR for preset changes
	if (import.meta.dev && import.meta.hot) {
		import.meta.hot.accept(() => {
			console.log('[Katlux] Preset files changed, clearing cache')
			resolver.clearCache()
		})
	}
})
