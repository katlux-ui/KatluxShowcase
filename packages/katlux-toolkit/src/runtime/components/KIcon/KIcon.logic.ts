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

	const widthPx = computed(() =>
		typeof props.width === 'number' || typeof props.width === 'string'
			? `${props.width}px`
			: props.width
	)
	const heightPx = computed(() =>
		typeof props.height === 'number' || typeof props.height === 'string'
			? `${props.height}px`
			: props.height
				? props.height
				: '12px'
	)

	const iconComponent = computed(() => iconMap[props.iconname] || null)

	return {
		widthPx,
		heightPx,
		iconComponent
	}
}
