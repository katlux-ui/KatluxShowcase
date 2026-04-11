import { ref, watch, onMounted, computed } from 'vue'

export interface KHourPickerProps {
	step?: number
	format?: string
	startHour?: string
	endHour?: string
	modelValue?: string
	placeholder?: string
	disabled?: boolean
	isOpen?: boolean
	showClear?: boolean
}

export const KHourPickerDefaultProps = {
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
	isOpen: {
		type: Boolean,
		default: false,
	},
	showClear: {
		type: Boolean,
		default: false,
	},
}

export function useKHourPickerLogic(props: KHourPickerProps) {
	const isOpen = ref(props.isOpen || false)
	const maskedModel = ref(props.modelValue || '')

	const textboxClicked = () => {
		if (props.disabled) return
		isOpen.value = !isOpen.value
	}

	const closeDropdown = () => {
		isOpen.value = false
	}

	const onTimeSelect = (time: string) => {
		maskedModel.value = time
		closeDropdown()
	}

	const clear = () => {
		maskedModel.value = ''
		closeDropdown()
	}

	// Watch for external changes to modelValue prop
	watch(() => props.modelValue, (val) => {
		maskedModel.value = val || ''
	})

	// Watch for external changes to isOpen prop
	watch(() => props.isOpen, (val) => {
		isOpen.value = !!val
	})

	return {
		isOpen,
		maskedModel,
		textboxClicked,
		closeDropdown,
		onTimeSelect,
		clear,
	}
}
