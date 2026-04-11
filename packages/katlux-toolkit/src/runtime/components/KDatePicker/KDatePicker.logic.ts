import { ref, watch, onMounted, computed, type PropType } from 'vue'
import type {
	IMarkedDay,
	IDefinedDay,
} from '../KCalendar/types'

export interface KDatePickerProps {
	format: string
	day?: Date | string
	modelValue?: Date | string
	isOpen?: boolean
	showClear?: boolean
	calendarDefinedDays: IDefinedDay[]
	calendarMarkedDays: IMarkedDay[]
	teleportTo?: string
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
	showClear: {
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
	teleportTo: {
		type: String as PropType<string>,
		default: undefined,
	},
}

export function useKDatePickerLogic(props: KDatePickerProps) {
	const _date = ref<Date | string>('')
	const maskedModel = ref<string>('')
	const calendarShow = ref(false)

	// Watch maskedModel to sync back to _date when user types
	watch(maskedModel, (newVal) => {
		if (newVal === '') {
			if (_date.value !== '') {
				_date.value = ''
			}
			return
		}

		// Try to parse the raw value based on the format
		// MM-DD-YYYY -> MM at 0, DD at 2, YYYY at 4 in raw
		const format = props.format
		let day = '', month = '', year = ''

		for (let i = 0; i < format.length; i++) {
			const char = format[i]
			if (char === 'M') {
				month += newVal[i] || ''
			} else if (char === 'D') {
				day += newVal[i] || ''
			} else if (char === 'Y') {
				year += newVal[i] || ''
			}
			// separators: no appending, but position i already aligns with newVal[i]
		}

		if (month.length === 2 && day.length === 2 && year.length === 4) {
			const d = new Date(parseInt(year), parseInt(month) - 1, parseInt(day))
			if (!isNaN(d.getTime())) {
				// Comparison guard
				const oldTime = _date.value instanceof Date ? _date.value.getTime() : new Date(_date.value).getTime()
				if (d.getTime() !== oldTime) {
					_date.value = d
				}
			}
		}
	})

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
			const d1 = newDay instanceof Date ? newDay.getTime() : new Date(newDay).getTime()
			const d2 = _date.value instanceof Date ? _date.value.getTime() : new Date(_date.value).getTime()

			if (d1 !== d2) {
				_date.value = newDay
				syncMaskedModel(newDay)
			}
		}
	})

	// Watch for external changes to modelValue prop
	watch(() => props.modelValue, (newVal) => {
		if (newVal) {
			const d1 = newVal instanceof Date ? newVal.getTime() : new Date(newVal).getTime()
			const d2 = _date.value instanceof Date ? _date.value.getTime() : new Date(_date.value).getTime()

			if (d1 !== d2) {
				_date.value = newVal
				syncMaskedModel(newVal)
			}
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
