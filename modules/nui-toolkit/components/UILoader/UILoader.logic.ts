import { defineProps } from 'vue'

export interface UILoaderProps {
	loading?: boolean
	overlay?: boolean
	size?: 'small' | 'medium' | 'large'
}

export const UILoaderDefaultProps = {
	loading: {
		type: Boolean,
		default: false
	},
	overlay: {
		type: Boolean,
		default: false
	},
	size: {
		type: String as PropType<'small' | 'medium' | 'large'>,
		default: 'medium'
	}
}

export function useUILoaderLogic(props: UILoaderProps) {
	const loaderClasses = computed(() => [
		{ 'is-overlay': props.overlay },
		{ 'is-loading': props.loading },
		`is-${props.size || 'medium'}`
	])

	return {
		loaderClasses
	}
}
