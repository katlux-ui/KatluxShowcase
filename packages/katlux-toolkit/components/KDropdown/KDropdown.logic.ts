import { ref, watch, onMounted } from 'vue'

export interface KDropdownProps {
	isOpen: boolean
	fullWidth: boolean
}

export interface KDropdownEmits {
	(e: 'update:isOpen', value: boolean): void
}

export const KDropdownDefaultProps = {
	isOpen: {
		type: Boolean,
		default: false,
	},
	fullWidth: {
		type: Boolean,
		default: false,
	},
}

export function useUIDropdownLogic(props: KDropdownProps, emit: KDropdownEmits) {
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
