import { computed, defineAsyncComponent, shallowReactive, type Component, type Ref } from 'vue'
import type {
	IComponentFnMeta,
	PresetComponentEntry,
	TAsyncComponentModuleLoader
} from '@katlux/toolkit/types'
import { useAppConfig, useState } from '#app'

export type { PresetComponentEntry } from '@katlux/toolkit/types'

/**
 * Module-level registry mapping preset names to their respective component loaders or component objects.
 *
 * IMPORTANT: We intentionally use a module-level shallowReactive instead of Nuxt's
 * useState here. useState pushes its value into Nuxt's SSR payload which is
 * serialized via `devalue`. Loader functions (`() => import(…)`) are not
 * serializable and cause "Cannot stringify a function" crashes at render time.
 *
 * Loader functions are determined at build time and are identical for every SSR
 * request, so a module-level store is safe — there is no per-request data here.
 */
const _loadersRegistry = shallowReactive<Record<string, Record<string, PresetComponentEntry>>>({})

/**
 * Cache for defined async components: `${presetName}:${componentBaseName}` -> Component
 * Prevents re-creating defineAsyncComponent wrapper instances across re-renders.
 */
const _asyncComponentCache = new Map<string, Component>()

/**
 * Hoisted internal preset loaders.
 * Using import.meta.glob at module scope so Vite scans the directory tree once at build/bundle time,
 * NOT inside computed callbacks on every component instance.
 */
const _internalPresetLoaders = import.meta.glob([
	'../presets/**/*.vue',
	'!../presets/default/**/*.vue',
	'../../runtime/presets/**/*.vue',
	'!../../runtime/presets/default/**/*.vue',
	'~/presets/**/*.vue',
	'@/presets/**/*.vue'
])

/**
 * API for Nuxt preset plugins or tenant configurations to register their component loaders or components.
 */
export function registerPresetComponents(presetName: string, loaders: Record<string, PresetComponentEntry>) {
	_loadersRegistry[presetName] = loaders
}

/**
 * Reset caches (useful for testing or hot reloading)
 */
export function clearPresetComponentCache() {
	_asyncComponentCache.clear()
	for (const key in _loadersRegistry) {
		Reflect.deleteProperty(_loadersRegistry, key)
	}
}

/**
 * Helper to identify whether an entry is a direct Vue component vs an async loader function.
 */
function isDirectComponent(entry: unknown): boolean {
	if (!entry) return false
	// Direct object component: { setup?, render?, template?, ... }
	if (typeof entry === 'object') return true
	// Direct functional or class component: has setup, render, __name, or __file
	if (typeof entry === 'function') {
		const fnMeta = entry as IComponentFnMeta
		return Boolean(fnMeta.setup || fnMeta.render || fnMeta.__name || fnMeta.__file)
	}
	return false
}

/**
 * Composable for dynamically loading preset components across a cascade of active presets.
 *
 * @param componentBaseName - Base name of the component (e.g., 'KButton')
 * @param defaultComponent - The default preset component to fall back to
 * @returns A computed ref resolving to the correct Component for the active preset stack
 */
export function usePresetComponent(
	componentBaseName: string,
	defaultComponent: Component
) {
	let activePresetState: Ref<string | string[]> | null = null
	try {
		activePresetState = useState<string | string[]>('katlux-active-preset-state')
	} catch {
		// Outside Nuxt or isolated unit test context
	}

	let appConfig: ReturnType<typeof useAppConfig> | null = null
	try {
		appConfig = useAppConfig()
	} catch {
		// Outside Nuxt or isolated unit test context
	}

	return computed(() => {
		const raw = activePresetState?.value ?? appConfig?.katluxToolkit?.activePreset

		// Fast-path: When activePreset is not set or exclusively 'default',
		// return defaultComponent synchronously with zero iterations.
		if (!raw || raw === 'default' || (Array.isArray(raw) && (raw.length === 0 || (raw.length === 1 && raw[0] === 'default')))) {
			return defaultComponent
		}

		const list = Array.isArray(raw) ? raw : [raw]
		const activePresets = list.filter((p: string) => p && p !== 'default')

		for (const presetName of activePresets) {
			const cacheKey = `${presetName}:${componentBaseName}`

			// 1. Check external preset loaders / components registered via registerPresetComponents()
			const externalLoaders = _loadersRegistry[presetName]
			if (externalLoaders) {
				const key = `./components/${componentBaseName}/${componentBaseName}.vue`
				const candidate = externalLoaders[key] || externalLoaders[componentBaseName] || externalLoaders[`${componentBaseName}.vue`]
				if (candidate) {
					// If already a direct component (pre-bundled tenant component), return immediately
					if (isDirectComponent(candidate)) {
						return candidate as Component
					}
					// Otherwise, retrieve or create cached async component wrapper
					let cached = _asyncComponentCache.get(cacheKey)
					if (!cached) {
						cached = defineAsyncComponent({
							loader: candidate as TAsyncComponentModuleLoader,
							errorComponent: defaultComponent
						})
						_asyncComponentCache.set(cacheKey, cached!)
					}
					return cached
				}
			}

			// 2. Check internal presets from hoisted import.meta.glob
			let internalLoader: TAsyncComponentModuleLoader | undefined
			const targetSuffix = `/presets/${presetName}/components/${componentBaseName}/${componentBaseName}.vue`

			for (const [key, importFn] of Object.entries(_internalPresetLoaders)) {
				if (key.endsWith(targetSuffix)) {
					internalLoader = importFn as TAsyncComponentModuleLoader
					break
				}
			}

			if (internalLoader) {
				let cached = _asyncComponentCache.get(cacheKey)
				if (!cached) {
					cached = defineAsyncComponent({
						loader: internalLoader,
						errorComponent: defaultComponent
					})
					_asyncComponentCache.set(cacheKey, cached!)
				}
				return cached
			}
		}

		return defaultComponent
	})
}
