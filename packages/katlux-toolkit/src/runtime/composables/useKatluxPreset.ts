import { computed, type Ref } from 'vue'
import type { IKatluxAppConfigCompat, IKatluxPresetOption } from '@katlux/toolkit/types'
import {
	KATLUX_PRESET_STATE_KEY,
	getInjectedKatluxContext,
	getKatluxBridgeFn,
	getStandalonePresetRef,
	syncDocumentPreset,
	writePresetCookie
} from './useKatluxContext'

/**
 * Cross-framework preset composable working identically in Nuxt (synced with app config,
 * SSR `useState`, and cookies) and standalone Vue 3 CSR (synced with `provide`/`inject` context,
 * cookies, and `<html data-preset="...">`).
 */
export function useKatluxPreset() {
	const injected = getInjectedKatluxContext()
	if (injected) {
		const activePreset = computed<string | string[]>(() => injected.activePreset.value ?? 'default')
		const presetList = computed<IKatluxPresetOption[]>(() => injected.presetList.value ?? [])
		const setPreset = (preset: string | string[]) => {
			injected.setPreset(preset)
		}
		return { activePreset, presetList, setPreset }
	}

	const useStateFn = getKatluxBridgeFn('useState')
	let activePresetState: Ref<string | string[]> | null = null
	if (useStateFn) {
		try {
			activePresetState = useStateFn<string | string[]>(KATLUX_PRESET_STATE_KEY)
		} catch {
			// Outside active Nuxt context
		}
	}

	const useAppConfigFn = getKatluxBridgeFn('useAppConfig')
	let appConfig: IKatluxAppConfigCompat | null = null
	if (useAppConfigFn) {
		try {
			appConfig = useAppConfigFn()
		} catch {
			// Outside active Nuxt context
		}
	}

	const standalonePreset = getStandalonePresetRef()

	const activePreset = computed<string | string[]>(() => {
		const stateVal = activePresetState?.value
		if (stateVal !== undefined && stateVal !== null && stateVal !== '') {
			return stateVal
		}
		const cfgVal = appConfig?.katluxToolkit?.activePreset
		if (cfgVal !== undefined && cfgVal !== null && cfgVal !== '') {
			return cfgVal
		}
		return standalonePreset.value ?? 'default'
	})

	const presetList = computed<IKatluxPresetOption[]>(() => {
		const cfgList = appConfig?.katluxToolkit?.presetList
		return Array.isArray(cfgList) ? cfgList : []
	})

	const setPreset = (preset: string | string[]) => {
		if (activePresetState) {
			activePresetState.value = preset
		}
		standalonePreset.value = preset

		// Re-fetch appConfig lazily in case the caller swapped config or context
		const currentAppConfig = appConfig ?? (() => {
			const fn = getKatluxBridgeFn('useAppConfig')
			if (!fn) return null
			try {
				return fn()
			} catch {
				return null
			}
		})()

		if (currentAppConfig?.katluxToolkit) {
			currentAppConfig.katluxToolkit.activePreset = preset
		}

		// Notify Nuxt PresetResolver if present
		const useNuxtAppFn = getKatluxBridgeFn('useNuxtApp')
		if (useNuxtAppFn) {
			try {
				const nuxtApp = useNuxtAppFn() as { $presetResolver?: { setActivePreset?: (p: string | string[]) => void } }
				if (typeof nuxtApp?.$presetResolver?.setActivePreset === 'function') {
					nuxtApp.$presetResolver.setActivePreset(preset)
				}
			} catch {
				// Outside active Nuxt context
			}
		}

		writePresetCookie(preset)
		syncDocumentPreset(preset)
	}

	return { activePreset, presetList, setPreset }
}
