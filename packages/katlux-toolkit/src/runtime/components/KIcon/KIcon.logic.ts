import { computed } from 'vue'

export interface KIconProps {
	iconname: string
	width?: number | string
	height?: number | string
	rotate?: number | string
}

export const KIconDefaultProps = {
	iconname: {
		type: String,
		required: true,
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

export function useKIconLogic(props: KIconProps) {
	// Automatically import all SVGs in the svg folder as RAW strings (Vite native feature)
	const modules = import.meta.glob('../../presets/default/assets/svg/*.svg', { eager: true, as: 'raw' })

	// Build the icon map: { iconname: svgContent }
	const iconMap: Record<string, string> = {}
	for (const path in modules) {
		const match = path.match(/([^/]+)\.svg$/)
		if (match) {
			iconMap[match[1]] = modules[path] as string
		}
	}

	const formatSize = (val: number | string | undefined) => {
		if (val === undefined || val === null || val === '') return undefined
		if (typeof val === 'number') return `${val}px`
		if (typeof val === 'string') {
			// If it's a pure number string, append px
			if (/^\d+$/.test(val)) return `${val}px`
			// Otherwise assume it already has units or is a CSS variable
			return val
		}
		return val
	}

	const widthPx = computed(() => formatSize(props.width))
	const heightPx = computed(() => formatSize(props.height) || '12px')

	const iconComponent = computed(() => iconMap[props.iconname] || null)

	return {
		widthPx,
		heightPx,
		iconComponent
	}
}
