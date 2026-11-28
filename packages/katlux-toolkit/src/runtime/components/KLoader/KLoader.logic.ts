import { defineProps, computed, type PropType } from 'vue'
import type { KLoaderProps } from '@katlux/toolkit/types'

export type { KLoaderProps } from '@katlux/toolkit/types'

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
	},
	label: {
		type: String,
		default: undefined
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
