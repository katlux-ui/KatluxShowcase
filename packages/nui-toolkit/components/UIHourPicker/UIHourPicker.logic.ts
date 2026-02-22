import { ref, watch, onMounted, computed } from 'vue'

export interface UIHourPickerProps {
	step?: number
	format?: string
	startHour?: string
	endHour?: string
	modelValue?: string
	placeholder?: string
	disabled?: boolean
}

export const UIHourPickerDefaultProps = {
	step: {
		type: Number,
		default: 30, // minutes
	},
	format: {
		type: String,
		default: 'HH:mm',
	},
	startHour: {
		type: String,
		default: '00:00',
	},
	endHour: {
		type: String,
		default: undefined,
	},
	modelValue: {
		type: String,
		default: '',
	},
	placeholder: {
		type: String,
		default: '',
	},
	disabled: {
		type: Boolean,
		default: false,
	},
}

export function useUIHourPickerLogic(props: UIHourPickerProps, emit: (event: string, ...args: any[]) => void) {
	const isOpen = ref(false)
	const inputValue = ref(props.modelValue || '')

	const toggleDropdown = () => {
		if (props.disabled) return
		isOpen.value = !isOpen.value
	}

	const closeDropdown = () => {
		isOpen.value = false
	}

	const onTimeSelect = (time: string) => {
		inputValue.value = time
		emit('update:modelValue', time)
		closeDropdown()
	}

	watch(() => props.modelValue, (val) => {
		inputValue.value = val || ''
	})

	return {
		isOpen,
		inputValue,
		toggleDropdown,
		closeDropdown,
		onTimeSelect,
	}
}
