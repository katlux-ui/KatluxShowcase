import { ref, watch, onMounted } from 'vue'

export interface UIDropdownProps {
	isOpen: boolean
	fullWidth: boolean
}

export interface UIDropdownEmits {
	(e: 'update:isOpen', value: boolean): void
}

export const UIDropdownDefaultProps = {
	isOpen: {
		type: Boolean,
		default: false,
	},
	fullWidth: {
		type: Boolean,
		default: false,
	},
}

export function useUIDropdownLogic(props: UIDropdownProps, emit: UIDropdownEmits) {
	const open = ref(false)

	const clickoutside = () => {
		open.value = false
		emit('update:isOpen', open.value)
	}

	watch(
		() => props.isOpen,
		(newValue) => {
			open.value = newValue
		}
	)

	onMounted(() => {
		open.value = props.isOpen
	})

	return {
		open,
		clickoutside,
	}
}
