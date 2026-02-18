import { computed, type PropType } from 'vue'

export interface UIButtonProps {
	type?: 'default' | 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'light' | 'dark'
	size?: 'large' | 'medium' | 'small'
	disabled?: boolean
	loading?: boolean
	href?: string
}

export interface UIButtonEmits {
	(e: 'click'): void
}

/**
 * UIButton Logic Composable
 * 
 * This composable contains all the business logic for the UIButton component,
 * separated from the presentation layer to enable template customization.
 * 
 * @param props - Component props
 * @param emit - Component emits
 * @returns Button logic and state
 */
export function useUIButtonLogic(props: UIButtonProps, emit: UIButtonEmits) {
	// Computed properties
	const isLink = computed(() => !!props.href)
	const isDisabled = computed(() => props.disabled || props.loading)

	// CSS classes
	const buttonClasses = computed(() => [
		props.type || 'default',
		props.size || 'medium',
		{ disabled: isDisabled.value },
	])

	// Event handlers
	const onClick = () => {
		if (isDisabled.value) return
		emit('click')
	}

	return {
		isLink,
		isDisabled,
		buttonClasses,
		onClick,
	}
}

/**
 * Default props for UIButton
 */
export const UIButtonDefaultProps = {
	type: {
		type: String as PropType<UIButtonProps['type']>,
		default: 'default',
	},
	size: {
		type: String as PropType<UIButtonProps['size']>,
		default: 'medium',
	},
	disabled: {
		type: Boolean,
		default: false,
	},
	loading: {
		type: Boolean,
		default: false,
	},
	href: {
		type: String,
		default: undefined,
	},
}
