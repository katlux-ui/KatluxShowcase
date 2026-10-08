import { computed, type PropType } from 'vue'

export interface KButtonProps {
	type?: 'default' | 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'light' | 'dark'
	size?: 'large' | 'medium' | 'small'
	disabled?: boolean
	loading?: boolean
	iconOnly?: boolean
	href?: string
}

export interface KButtonEmits {
	(e: 'click'): void
}

/**
 * KButton Logic Composable
 * 
 * This composable contains all the business logic for the KButton component,
 * separated from the presentation layer to enable template customization.
 * 
 * @param props - Component props
 * @param emit - Component emits
 * @returns Button logic and state
 */
export function useKButtonLogic(props: KButtonProps, emit: KButtonEmits) {
	// Computed properties
	const isLink = computed(() => !!props.href)
	const isDisabled = computed(() => props.disabled || props.loading)

	// CSS classes
	const buttonClasses = computed(() => [
		props.type || 'default',
		props.size || 'medium',
		{ disabled: isDisabled.value, 'icon-only': props.iconOnly },
	])

	// Event handlers
	const onClick = (e?: MouseEvent) => {
		if (isDisabled.value) {
			e?.preventDefault()
			return
		}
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
 * Default props for KButton
 */
export const KButtonDefaultProps = {
	type: {
		type: String as PropType<KButtonProps['type']>,
		default: 'default',
	},
	size: {
		type: String as PropType<KButtonProps['size']>,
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
	iconOnly: {
		type: Boolean,
		default: false,
	},
	href: {
		type: String,
		default: undefined,
	},
}
