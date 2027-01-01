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
const KATLUX_PRESET_CASCADE_STYLE_ID = 'katlux-preset-cascade'
const PRESET_ATTR_SELECTOR_RE = /\[data-preset~=(?:"([^"]+)"|'([^']+)'|([^\]\s]+))\]/g
let _lastCascadePreset: string | string[] | null | undefined = null
let _pendingSheetLoadListener = false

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
 * Returns unique active presets ordered from lowest to highest CSS cascade priority,
 * always starting with `'default'` and ending with the highest-priority override (stack index `0`).
 */
export function getOrderedPresetStack(val: string | string[] | null | undefined): string[] {
	const rawList = Array.isArray(val) ? val : (val ? [val] : [])
	const uniqueOverrides: string[] = []
	for (const item of rawList) {
		const trimmed = typeof item === 'string' ? item.trim() : ''
		if (trimmed && trimmed !== 'default' && !uniqueOverrides.includes(trimmed)) {
			uniqueOverrides.push(trimmed)
		}
	}
	return ['default', ...uniqueOverrides.reverse()]
}

function serializeStyleDeclarations(styleRule: CSSStyleRule): string {
	const style = styleRule.style
	const decls: string[] = []
	for (let i = 0; i < style.length; i++) {
		const prop = style[i]
		if (!prop) continue
		const value = style.getPropertyValue(prop)
		if (!value) continue
		const priority = style.getPropertyPriority(prop)
		decls.push(priority ? `${prop}: ${value} !${priority};` : `${prop}: ${value};`)
	}
	if (decls.length > 0) {
		return decls.join(' ')
	}
	// Fallback for CSSOM implementations (e.g. jsdom) that omit custom properties from style.length
	const raw = typeof styleRule.cssText === 'string' ? styleRule.cssText : ''
	const start = raw.indexOf('{')
	const end = raw.lastIndexOf('}')
	if (start !== -1 && end > start) {
		return raw.slice(start + 1, end).trim()
	}
	return ''
}

function collectPresetRulesFromList(
	rules: CSSRuleList,
	priorityMap: Map<string, number>,
	buckets: Map<string, string[]>,
	wrapCondition?: string
): void {
	for (let i = 0; i < rules.length; i++) {
		const rule = rules[i]
		if (!rule) continue

		// Handle CSSGroupingRule (@media, @supports, @layer) recursively — exclude CSSStyleRule (type === 1),
		// which also exposes `.cssRules` in modern browsers (CSS Nesting) and happy-dom.
		const maybeGroup = rule as CSSRule & { cssRules?: CSSRuleList; conditionText?: string; media?: MediaList }
		if (rule.type !== 1 && maybeGroup.cssRules && typeof maybeGroup.cssRules.length === 'number') {
			let nextWrap = wrapCondition
			if (rule.type === 4 && maybeGroup.media?.mediaText) {
				const cond = `@media ${maybeGroup.media.mediaText}`
				nextWrap = wrapCondition ? `${wrapCondition} { ${cond}` : cond
			} else if (typeof maybeGroup.conditionText === 'string' && maybeGroup.conditionText) {
				const prefix = rule.type === 12 ? '@supports' : ''
				if (prefix) {
					const cond = `${prefix} ${maybeGroup.conditionText}`
					nextWrap = wrapCondition ? `${wrapCondition} { ${cond}` : cond
				}
			}
			collectPresetRulesFromList(maybeGroup.cssRules, priorityMap, buckets, nextWrap)
			continue
		}

		// CSSStyleRule (type === 1)
		const styleRule = rule as CSSStyleRule
		if (rule.type !== 1 || !styleRule.selectorText || !styleRule.style) continue

		const selectors = styleRule.selectorText.split(',')
		const matchedSelectors = new Map<string, string[]>()

		for (const rawSelector of selectors) {
			const selector = rawSelector.trim()
			if (!selector.includes('[data-preset~=')) continue

			let targetPreset: string | null = null
			let bestPriority = -1
			PRESET_ATTR_SELECTOR_RE.lastIndex = 0
			let match: RegExpExecArray | null
			while ((match = PRESET_ATTR_SELECTOR_RE.exec(selector)) !== null) {
				const presetName = match[1] || match[2] || match[3] || ''
				const prio = priorityMap.get(presetName)
				if (prio !== undefined && prio > bestPriority) {
					bestPriority = prio
					targetPreset = presetName
				}
			}

			if (!targetPreset) continue

			// Boost specificity from (0,1,0) to (0,2,0) via [data-preset][data-preset~="..."]
			// so dynamic cascade rules always outrank static stylesheet source order.
			const boostedSelector = selector.replace(
				PRESET_ATTR_SELECTOR_RE,
				(_full, q1, q2, bare) => {
					const name = q1 || q2 || bare
					return priorityMap.has(name) ? `[data-preset][data-preset~="${name}"]` : `[data-preset~="${name}"]`
				}
			)

			const list = matchedSelectors.get(targetPreset) || []
			list.push(boostedSelector)
			matchedSelectors.set(targetPreset, list)
		}

		if (matchedSelectors.size === 0) continue

		const declarations = serializeStyleDeclarations(styleRule)
		if (!declarations) continue

		for (const [presetName, boostedList] of matchedSelectors.entries()) {
			const ruleText = `${boostedList.join(', ')} { ${declarations} }`
			const wrapped = wrapCondition
				? `${wrapCondition} { ${ruleText} ${'}'.repeat(wrapCondition.split('{').length)}`
				: ruleText
			const bucket = buckets.get(presetName)
			if (bucket) {
				bucket.push(wrapped)
			}
		}
	}
}

/**
 * Re-emits active `[data-preset~="<name>"]` CSS rules in dynamic stack priority order
 * (`default` -> lowest override -> ... -> highest override) into a dedicated `<style>`
 * element so CSS custom properties respect runtime preset stack ordering regardless of
 * static stylesheet load order.
 */
export function syncPresetCascadeStyles(val: string | string[] | null | undefined): void {
	if (typeof document === 'undefined' || !document.head) return
	_lastCascadePreset = val

	const orderedStack = getOrderedPresetStack(val)
	const overridePresets = orderedStack.slice(1)

	let styleEl = document.getElementById(KATLUX_PRESET_CASCADE_STYLE_ID) as HTMLStyleElement | null

	// Single preset or default-only has no inter-preset CSS ordering conflict
	if (overridePresets.length <= 1) {
		if (styleEl) {
			styleEl.textContent = ''
		}
		return
	}

	if (typeof window !== 'undefined' && document.readyState !== 'complete' && !_pendingSheetLoadListener) {
		_pendingSheetLoadListener = true
		window.addEventListener('load', () => {
			_pendingSheetLoadListener = false
			syncPresetCascadeStyles(_lastCascadePreset)
		}, { once: true })
	}

	const priorityMap = new Map<string, number>()
	const buckets = new Map<string, string[]>()
	overridePresets.forEach((name, idx) => {
		priorityMap.set(name, idx)
		buckets.set(name, [])
	})

	const sheets = Array.from(document.styleSheets || [])
	for (const sheet of sheets) {
		if (styleEl && sheet.ownerNode === styleEl) continue
		let rules: CSSRuleList
		try {
			rules = sheet.cssRules
		} catch {
			// Skip cross-origin stylesheets that block cssRules access
			continue
		}
		if (rules) {
			collectPresetRulesFromList(rules, priorityMap, buckets)
		}
	}

	const output: string[] = []
	for (const name of overridePresets) {
		const bucket = buckets.get(name)
		if (bucket && bucket.length > 0) {
			output.push(...bucket)
		}
	}

	if (!styleEl) {
		styleEl = document.createElement('style')
		styleEl.id = KATLUX_PRESET_CASCADE_STYLE_ID
		document.head.appendChild(styleEl)
	} else if (document.head.lastElementChild !== styleEl) {
		document.head.appendChild(styleEl)
	}

	styleEl.textContent = output.join('\n')
}

/**
 * Synchronizes `<html data-preset="...">` and dynamic preset stack CSS cascade ordering
 * in DOM environments (standalone Vue 3 CSR and runtime switching).
 */
export function syncDocumentPreset(val: string | string[] | null | undefined): void {
	if (typeof document !== 'undefined' && document.documentElement) {
		document.documentElement.setAttribute('data-preset', formatPresetAttribute(val))
		syncPresetCascadeStyles(val)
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
