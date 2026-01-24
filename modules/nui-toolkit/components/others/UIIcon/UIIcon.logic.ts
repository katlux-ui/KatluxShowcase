import { computed } from 'vue'

export interface UIIconProps {
	iconname: string
	width?: number | string
	height?: number | string
	rotate?: number | string
}

export const UIIconDefaultProps = {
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

export function useUIIconLogic(props: UIIconProps) {
	// Automatically import all SVGs in the svg folder
	const modules = import.meta.glob('../../../templates/default/assets/svg/*.svg', { eager: true })

	// Build the icon map: { iconname: component }
	const iconMap: Record<string, any> = {}
	for (const path in modules) {
		const match = path.match(/([^/]+)\.svg$/)
		if (match) {
			iconMap[match[1]] = (modules[path] as any).default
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
