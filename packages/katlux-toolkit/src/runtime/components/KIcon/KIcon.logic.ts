import { computed, ref, watch, shallowRef } from 'vue'

export interface KIconProps {
	iconname?: string
	name?: string
	width?: number | string
	height?: number | string
	rotate?: number | string
}

export const KIconDefaultProps = {
	iconname: {
		type: String,
		default: '',
	},
	name: {
		type: String,
		default: undefined,
	},
	width: {
		type: [Number, String],
		default: undefined,
	},
	height: {
		type: [Number, String],
		default: 12,
	},
	rotate: {
		type: [Number, String],
		default: 0,
	},
}

/**
 * Global SVG in-memory cache and async loader registry.
 * Hoisted to module-level scope so Vite processes glob imports ONCE at module load,
 * rather than rebuilding the regex dictionary on every component mount.
 */
const _svgCache = new Map<string, string>()
const _asyncSvgLoaders = new Map<string, () => Promise<string>>()

// Hoisted module-level glob for built-in default preset icons
const _defaultSvgModules = import.meta.glob('../../presets/default/assets/svg/*.svg', {
	eager: true,
	query: '?raw',
	import: 'default'
})

for (const path in _defaultSvgModules) {
	const match = path.match(/([^/]+)\.svg$/)
	if (match) {
		_svgCache.set(match[1], _defaultSvgModules[path] as string)
	}
}

/**
 * Register a custom SVG icon or dynamic loader.
 * Allows tenant themes, packages, or apps to register custom iconography.
 */
export function registerSvgIcon(name: string, svgOrLoader: string | (() => Promise<string>)): void {
	if (typeof svgOrLoader === 'string') {
		_svgCache.set(name, svgOrLoader)
	} else {
		_asyncSvgLoaders.set(name, svgOrLoader)
	}
}

/**
 * Get an SVG string directly from the in-memory cache if available.
 */
export function getCachedSvgIcon(name: string): string | undefined {
	return _svgCache.get(name)
}

/**
 * Clear the SVG cache (primarily for test environments).
 */
export function clearSvgCache(): void {
	_svgCache.clear()
	_asyncSvgLoaders.clear()
	// Re-populate built-in icons
	for (const path in _defaultSvgModules) {
		const match = path.match(/([^/]+)\.svg$/)
		if (match) {
			_svgCache.set(match[1], _defaultSvgModules[path] as string)
		}
	}
}

export function formatIconSize(val: number | string | undefined): string | undefined {
	if (val === undefined || val === null || val === '') return undefined
	if (typeof val === 'number') return `${val}px`
	if (typeof val === 'string') {
		// If it's a pure number string, append px
		if (/^\d+$/.test(val)) return `${val}px`
		// Otherwise assume it already has units or is a CSS variable
		return val
	}
	return String(val)
}

export function useKIconLogic(props: KIconProps) {
	const widthPx = computed(() => formatIconSize(props.width))
	const heightPx = computed(() => formatIconSize(props.height) || '12px')

	const activeIconName = computed(() => props.iconname || props.name || '')
	const asyncLoadedSvg = shallowRef<string | null>(null)

	// Watch for async icon loader triggers if not immediately cached
	watch(
		() => activeIconName.value,
		(name) => {
			if (!name || name.startsWith('<svg') || _svgCache.has(name)) {
				asyncLoadedSvg.value = null
				return
			}
			const loader = _asyncSvgLoaders.get(name)
			if (loader) {
				loader()
					.then((raw) => {
						_svgCache.set(name, raw)
						if (activeIconName.value === name) {
							asyncLoadedSvg.value = raw
						}
					})
					.catch((err) => {
						console.warn(`[KIcon] Failed to load icon: ${name}`, err)
						asyncLoadedSvg.value = null
					})
			} else {
				asyncLoadedSvg.value = null
			}
		},
		{ immediate: true }
	)

	const iconComponent = computed(() => {
		const name = activeIconName.value
		if (!name) return null
		// Inline raw SVG support
		if (name.startsWith('<svg')) return name
		// Synchronous fast-path: built-in or cached icon
		const cached = _svgCache.get(name)
		if (cached) return cached
		// Dynamic asynchronously loaded icon
		return asyncLoadedSvg.value
	})

	return {
		widthPx,
		heightPx,
		iconComponent
	}
}
