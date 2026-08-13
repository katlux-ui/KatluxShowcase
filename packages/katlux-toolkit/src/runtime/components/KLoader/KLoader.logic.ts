import { defineProps, computed, type PropType } from 'vue'

export interface KLoaderProps {
	loading?: boolean
	overlay?: boolean
	size?: 'small' | 'medium' | 'large'
}

export const KLoaderDefaultProps = {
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

export function useKLoaderLogic(props: KLoaderProps) {
	const loaderClasses = computed(() => [
		{ 'is-overlay': props.overlay },
		{ 'is-loading': props.loading },
		`is-${props.size || 'medium'}`
	])

	return {
		loaderClasses
	}
}
