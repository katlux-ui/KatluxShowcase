import { ref, watch, onMounted, computed, type PropType } from 'vue'
import type {
	IMarkedDay,
	IDefinedDay,
} from '@katlux/toolkit/components/KCalendar/types.ts'

export interface KDatePickerProps {
	format: string
	day?: Date | string
	modelValue?: Date | string
	isOpen?: boolean
	calendarDefinedDays: IDefinedDay[]
	calendarMarkedDays: IMarkedDay[]
}

export const KDatePickerDefaultProps = {
	format: {
		type: String,
		default: 'MM-DD-YYYY',
	},
	day: {
		type: [Date, String],
		default: undefined,
	},
	modelValue: {
		type: [Date, String],
		default: undefined,
	},
	isOpen: {
		type: Boolean,
		default: false,
	},
	calendarDefinedDays: {
		type: Array as PropType<IDefinedDay[]>,
		default: () => [],
	},
	calendarMarkedDays: {
		type: Array as PropType<IMarkedDay[]>,
		default: () => [],
	},
}

export function useKDatePickerLogic(props: KDatePickerProps) {
	const _date = ref<Date | string>('')
	const maskedModel = ref<string>('')
	const calendarShow = ref(false)

	const textboxClicked = () => {
		calendarShow.value = true
	}

	const dateSelected = (date: Date) => {
		console.log('Date selected:', date)
		_date.value = date
		const formatted = formatDate(date)
		console.log('Formatted date:', formatted)
		maskedModel.value = formatted
		console.log('maskedModel.value after update:', maskedModel.value)
		calendarShow.value = false // Close the calendar after selection
	}

	const formatDate = (date: Date): string => {
		const day = date.getDate().toString().padStart(2, '0')
		const month = (date.getMonth() + 1).toString().padStart(2, '0')
		const year = date.getFullYear()

		// Use the format prop to build the formatted string
		let formattedDate = props.format
		formattedDate = formattedDate.replace('DD', day)
		formattedDate = formattedDate.replace('MM', month)
		formattedDate = formattedDate.replace('YYYY', year.toString())

		return formattedDate
	}

	onMounted(() => {
		if (props.modelValue) {
			_date.value = props.modelValue
		} else if (props.day) {
			_date.value = props.day
		}

		if (props.isOpen) {
			calendarShow.value = props.isOpen
		}
		// Initialize maskedModel with formatted _date if it exists
		if (_date.value) {
			const initialDate = _date.value instanceof Date ? _date.value : new Date(_date.value)
			if (!isNaN(initialDate.getTime())) {
				maskedModel.value = formatDate(initialDate)
			}
		}
	})

	// Watch for external changes to day prop
	watch(() => props.day, (newDay) => {
		if (newDay) {
			_date.value = newDay
			syncMaskedModel(newDay)
		}
	})

	// Watch for external changes to modelValue prop
	watch(() => props.modelValue, (newVal) => {
		if (newVal) {
			_date.value = newVal
			syncMaskedModel(newVal)
		}
	})

	// Watch for external changes to isOpen prop
	watch(() => props.isOpen, (newVal) => {
		calendarShow.value = !!newVal
	})

	const syncMaskedModel = (val: Date | string) => {
		const d = val instanceof Date ? val : new Date(val)
		if (!isNaN(d.getTime())) {
			maskedModel.value = formatDate(d)
		}
	}

	// Compute calendar day - use prop if provided, otherwise use current date
	const calendarDay = computed(() => {
		const val = props.modelValue || props.day
		if (val) {
			return val
		}
		// Default to current date
		return new Date()
	})

	return {
		_date,
		maskedModel,
		calendarShow,
		calendarDay,
		textboxClicked,
		dateSelected,
	}
}
