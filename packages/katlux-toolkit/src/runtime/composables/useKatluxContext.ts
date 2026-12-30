import { hasInjectionContext, inject, provide, ref, type App, type InjectionKey, type Ref } from 'vue'
import type {
	IKatluxAppConfigCompat,
	IKatluxContextGlobals,
	IKatluxPresetOption,
	IKatluxRuntimeBridge,
	IKatluxRuntimeContext,
	IKatluxToolkitConfig
} from '@katlux/toolkit/types'

export const KATLUX_CONTEXT_KEY: InjectionKey<IKatluxRuntimeContext> = Symbol('katlux-runtime-context')
export const KATLUX_PRESET_STATE_KEY = 'katlux-active-preset-state'
export const KATLUX_PRESET_COOKIE_KEY = 'katlux-active-preset'

/**
 * Stateless framework bridge populated by Nuxt plugins (`PresetPlugin`, `nuxtCompatPlugin`)
 * or custom host integrations. Stores composable function references only (no per-request data)
 * so concurrent SSR requests remain strictly isolated.
 */
let _bridge: IKatluxRuntimeBridge = {}

/**
 * Module-level reactive fallback state used only in standalone Vue 3 CSR environments
 * when neither an injected `KATLUX_CONTEXT_KEY` nor a Nuxt runtime bridge is present.
 */
const _standaloneActivePreset = ref<string | string[]>('default')
const _standalonePresetList = ref<IKatluxPresetOption[]>([])
const _standaloneConfig: IKatluxAppConfigCompat = {
	katluxToolkit: {
		activePreset: 'default',
		presetList: []
	}
}

export function setKatluxBridge(bridge: Partial<IKatluxRuntimeBridge> | null): void {
	if (!bridge) {
		_bridge = {}
		return
	}
	_bridge = { ..._bridge, ...bridge }
}

export function getKatluxBridge(): IKatluxRuntimeBridge {
	return _bridge
}

export function getKatluxBridgeFn<K extends keyof IKatluxRuntimeBridge>(
	name: K
): IKatluxRuntimeBridge[K] | null {
	const fromBridge = _bridge[name]
	if (typeof fromBridge === 'function') {
		return fromBridge
	}
	const globals = globalThis as unknown as IKatluxContextGlobals
	const fromGlobal = globals[name]
	if (typeof fromGlobal === 'function') {
		return fromGlobal as IKatluxRuntimeBridge[K]
	}
	return null
}

/**
 * Formats a preset string or stack into a space-separated `data-preset` attribute value
 * always containing `'default'` so `[data-preset~="..."]` cascade selectors match predictably.
 */
export function formatPresetAttribute(val: string | string[] | null | undefined): string {
	const list = Array.isArray(val) ? val : (val ? [val] : [])
	const set = new Set<string>(['default'])
	for (const item of list) {
		if (item) set.add(item)
	}
	return Array.from(set).join(' ')
}

/**
 * Synchronizes `<html data-preset="...">` in DOM environments (standalone Vue 3 CSR and runtime switching).
 */
export function syncDocumentPreset(val: string | string[] | null | undefined): void {
	if (typeof document !== 'undefined' && document.documentElement) {
		document.documentElement.setAttribute('data-preset', formatPresetAttribute(val))
	}
}

function parsePresetValue(raw: unknown): string | string[] | null {
	if (!raw) return null
	if (Array.isArray(raw)) return raw as string[]
	if (typeof raw !== 'string') return null
	const trimmed = raw.trim()
	if (!trimmed) return null
	try {
		if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
			const parsed = JSON.parse(trimmed)
			if (typeof parsed === 'string' || Array.isArray(parsed)) {
				return parsed as string | string[]
			}
		}
	} catch {
		// Fall through to raw string value
	}
	return trimmed
}

export function readPresetCookie(): string | string[] | null {
	const useCookieFn = getKatluxBridgeFn('useCookie')
	if (useCookieFn) {
		try {
			const cookieRef = useCookieFn<string | string[] | null>(KATLUX_PRESET_COOKIE_KEY)
			const parsed = parsePresetValue(cookieRef?.value)
			if (parsed !== null) return parsed
		} catch {
			// Outside active framework context; fall back to document.cookie
		}
	}

	if (typeof document !== 'undefined' && typeof document.cookie === 'string') {
		const cookies = document.cookie.split(';')
		const prefix = `${KATLUX_PRESET_COOKIE_KEY}=`
		for (const cookie of cookies) {
			const trimmed = cookie.trim()
			if (trimmed.startsWith(prefix)) {
				const rawVal = decodeURIComponent(trimmed.slice(prefix.length))
				return parsePresetValue(rawVal)
			}
		}
	}

	return null
}

export function writePresetCookie(presetName: string | string[]): void {
	const serialized = typeof presetName === 'string' ? presetName : JSON.stringify(presetName)
	const useCookieFn = getKatluxBridgeFn('useCookie')
	if (useCookieFn) {
		try {
			const cookieRef = useCookieFn<string | null>(KATLUX_PRESET_COOKIE_KEY)
			if (cookieRef) {
				cookieRef.value = serialized
				return
			}
		} catch {
			// Outside active framework context; fall back to document.cookie
		}
	}

	if (typeof document !== 'undefined') {
		document.cookie = `${KATLUX_PRESET_COOKIE_KEY}=${encodeURIComponent(serialized)}; path=/; max-age=31536000; SameSite=Lax`
	}
}

export function getInjectedKatluxContext(): IKatluxRuntimeContext | null {
	return hasInjectionContext() ? inject(KATLUX_CONTEXT_KEY, null) : null
}

export function getStandalonePresetRef() {
	return _standaloneActivePreset
}

export function resetStandaloneKatluxState(): void {
	_standaloneActivePreset.value = 'default'
	_standalonePresetList.value = []
	_standaloneConfig.katluxToolkit = {
		activePreset: 'default',
		presetList: []
	}
}

/**
 * Provides a scoped Katlux runtime context via Vue `provide()` (used by standalone Vue 3 apps
 * and isolated component tests).
 */
export function provideKatluxContext(
	options: Partial<IKatluxRuntimeContext> & { appConfig?: IKatluxAppConfigCompat } = {},
	app?: App
): IKatluxRuntimeContext {
	const config: IKatluxAppConfigCompat = options.config ?? options.appConfig ?? { katluxToolkit: {} }
	if (!config.katluxToolkit) {
		config.katluxToolkit = {}
	}
	const toolkitConfig = config.katluxToolkit as IKatluxToolkitConfig

	const cookiePreset = readPresetCookie()
	const initialPreset = options.activePreset?.value ?? cookiePreset ?? toolkitConfig.activePreset ?? 'default'
	const activePreset = options.activePreset ?? ref<string | string[]>(initialPreset)
	if (toolkitConfig.activePreset === undefined) {
		toolkitConfig.activePreset = activePreset.value
	}

	const presetList = options.presetList ?? ref<IKatluxPresetOption[]>(
		Array.isArray(toolkitConfig.presetList) ? toolkitConfig.presetList : []
	)

	const defaultSetPreset = (preset: string | string[]) => {
		activePreset.value = preset
		toolkitConfig.activePreset = preset
		writePresetCookie(preset)
		syncDocumentPreset(preset)
	}

	const context: IKatluxRuntimeContext = {
		config,
		activePreset,
		presetList,
		setPreset: options.setPreset ?? defaultSetPreset,
		i18n: options.i18n ?? null,
		presetsDir: options.presetsDir ?? toolkitConfig.presetsDir,
		linkComponent: options.linkComponent ?? null,
		event: options.event
	}

	syncDocumentPreset(activePreset.value)

	if (app) {
		app.provide(KATLUX_CONTEXT_KEY, context)
	} else if (hasInjectionContext()) {
		provide(KATLUX_CONTEXT_KEY, context)
	}

	return context
}

/**
 * Resolves the active Katlux runtime context from:
 * 1. Vue `inject(KATLUX_CONTEXT_KEY)` (standalone Vue 3 `provideKatluxContext` / app plugin)
 * 2. Bridged or ambient Nuxt composables (`useAppConfig`, `useState`, `useRuntimeConfig`, `useNuxtApp`)
 * 3. Standalone reactive fallback state (CSR-only)
 */
export function useKatluxRuntimeContext(): IKatluxRuntimeContext {
	const injected = getInjectedKatluxContext()
	if (injected) {
		return injected
	}

	const useAppConfigFn = getKatluxBridgeFn('useAppConfig')
	const useStateFn = getKatluxBridgeFn('useState')
	const useRuntimeConfigFn = getKatluxBridgeFn('useRuntimeConfig')
	const useNuxtAppFn = getKatluxBridgeFn('useNuxtApp')

	let appConfig: IKatluxAppConfigCompat | null = null
	if (useAppConfigFn) {
		try {
			appConfig = useAppConfigFn()
		} catch {
			// Outside active framework context
		}
	}

	let stateRef: ReturnType<NonNullable<IKatluxRuntimeBridge['useState']>> | null = null
	if (useStateFn) {
		try {
			stateRef = useStateFn<string | string[]>(KATLUX_PRESET_STATE_KEY)
		} catch {
			// Outside active framework context
		}
	}

	let presetsDir: string | undefined
	if (useRuntimeConfigFn) {
		try {
			const rc = useRuntimeConfigFn()
			presetsDir = rc?.public?.katluxToolkit?.presetsDir
		} catch {
			// Outside active framework context
		}
	}

	let i18n: IKatluxRuntimeContext['i18n'] = null
	if (useNuxtAppFn) {
		try {
			const nuxtApp = useNuxtAppFn()
			if (nuxtApp && (typeof nuxtApp.$t === 'function' || nuxtApp.$i18n || nuxtApp.i18n)) {
				const rawLocale = nuxtApp.$i18n?.locale ?? nuxtApp.i18n?.locale
				const tFn = typeof nuxtApp.$t === 'function'
					? nuxtApp.$t
					: (typeof nuxtApp.$i18n?.t === 'function' ? nuxtApp.$i18n.t.bind(nuxtApp.$i18n) : undefined)
				i18n = { t: tFn, locale: rawLocale }
			}
		} catch {
			// Outside active framework context
		}
	}

	const config = appConfig ?? _standaloneConfig
	const toolkitConfig = config.katluxToolkit as IKatluxToolkitConfig | undefined
	const activePreset: Ref<string | string[]> = (stateRef && stateRef.value !== undefined && stateRef.value !== null)
		? stateRef as Ref<string | string[]>
		: _standaloneActivePreset

	if (activePreset === _standaloneActivePreset && toolkitConfig?.activePreset !== undefined) {
		_standaloneActivePreset.value = toolkitConfig.activePreset
	}

	const presetList = ref<IKatluxPresetOption[]>(
		Array.isArray(toolkitConfig?.presetList) ? toolkitConfig.presetList : _standalonePresetList.value
	)

	const setPreset = (preset: string | string[]) => {
		if (stateRef) {
			stateRef.value = preset
		}
		_standaloneActivePreset.value = preset
		if (config.katluxToolkit) {
			(config.katluxToolkit as IKatluxToolkitConfig).activePreset = preset
		}
		writePresetCookie(preset)
		syncDocumentPreset(preset)
	}

	return {
		config,
		activePreset,
		presetList,
		setPreset,
		i18n,
		presetsDir: presetsDir ?? toolkitConfig?.presetsDir
	}
}

/**
 * useKatluxContext
 *
 * Provides request-scoped context (including the active H3 event) during SSR.
 * Pass this context to Katlux DataProviders (e.g. `new CAPIFlatServerDataProvider({ context: useKatluxContext() })`)
 * so that in-flight request deduplication and user cookie forwarding are isolated per SSR request,
 * avoiding cross-request data leaks.
 *
 * @returns An object containing `{ event }` on server when an active request event exists, or `null` on the client.
 */
export function useKatluxContext(): { event: unknown } | null {
	// If running on client, context is not required for SSR isolation
	const isClient = typeof window !== 'undefined' && !(import.meta as { server?: boolean })?.server
	if (isClient) {
		return null
	}

	const injected = getInjectedKatluxContext()
	if (injected?.event) {
		return { event: injected.event }
	}

	const globals = globalThis as unknown as IKatluxContextGlobals

	// 1. Try global useRequestEvent (bridged by nuxtCompatPlugin)
	try {
		const getReqEvent = globals.useRequestEvent
		if (typeof getReqEvent === 'function') {
			const evt = getReqEvent()
			if (evt) {
				return { event: evt }
			}
		}
	} catch { /* ignore when ambient useRequestEvent is unavailable */ }

	// 2. Try useNuxtApp ssrContext (bridged or global)
	try {
		const getNuxtApp = getKatluxBridgeFn('useNuxtApp')
		if (typeof getNuxtApp === 'function') {
			const app = getNuxtApp()
			if (app?.ssrContext?.event) {
				return { event: app.ssrContext.event }
			}
		}
	} catch { /* ignore when ambient useNuxtApp is unavailable */ }

	// 3. Try global Nitro / H3 event
	try {
		const nitroEvent = globals.__katlux_event || globals.__h3_event
		if (nitroEvent) {
			return { event: nitroEvent }
		}
	} catch { /* ignore when global Nitro/H3 event is unavailable */ }

	// 4. Try AsyncLocalStorage event getter
	try {
		const getAlsEvent = globals.__katlux_get_event
		if (typeof getAlsEvent === 'function') {
			const alsEvent = getAlsEvent()
			if (alsEvent) {
				return { event: alsEvent }
			}
		}
	} catch { /* ignore when ALS event getter is unavailable */ }

	return null
}
