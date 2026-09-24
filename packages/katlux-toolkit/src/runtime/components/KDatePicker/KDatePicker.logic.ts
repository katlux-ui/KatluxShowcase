import { ref, watch, onMounted, computed, type PropType } from 'vue'
import type {
	IMarkedDay,
	IDefinedDay,
} from '../KCalendar/types'

export interface KDatePickerProps {
	label?: string
	format: string
	day?: Date | string
	modelValue?: Date | string
	isOpen?: boolean
	showClear?: boolean
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	teleportTo?: string
	placeholder?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	align?: 'left' | 'right'
}

export const KDatePickerDefaultProps = {
	label: {
		type: String,
		default: '',
	},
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
	definedDays: {
		type: Array as PropType<IDefinedDay[]>,
		default: () => [],
	},
	markedDays: {
		type: Array as PropType<IMarkedDay[]>,
		default: () => [],
	},
	teleportTo: {
		type: String as PropType<string>,
		default: undefined,
	},
	placeholder: {
		type: String,
		default: undefined,
	},
	validation: {
		type: String as PropType<KDatePickerProps['validation']>,
		default: null,
		validator: (value: string) => [null, 'success', 'warning', 'error'].includes(value)
	},
	validationText: {
		type: String,
		default: ''
	},
	align: {
		type: String as PropType<KDatePickerProps['align']>,
		default: 'left'
	}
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
		}

		if (month.length === 2 && day.length === 2 && year.length === 4) {
			const d = new Date(parseInt(year), parseInt(month) - 1, parseInt(day))
			if (!isNaN(d.getTime())) {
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
		_date.value = date
		const formatted = formatDate(date)
		maskedModel.value = formatted
		calendarShow.value = false
	}

	const formatDate = (date: Date): string => {
		const day = date.getDate().toString().padStart(2, '0')
		const month = (date.getMonth() + 1).toString().padStart(2, '0')
		const year = date.getFullYear()

		let formattedDate = props.format
		formattedDate = formattedDate.replace('DD', day)
		formattedDate = formattedDate.replace('MM', month)
		formattedDate = formattedDate.replace('YYYY', year.toString())

		return formattedDate
	}

	const syncValue = (val: Date | string | undefined) => {
		if (val === undefined || val === null || val === '') {
			_date.value = ''
			maskedModel.value = ''
			return
		}

		const d = val instanceof Date ? val : new Date(val)
		if (!isNaN(d.getTime())) {
			_date.value = val
			maskedModel.value = formatDate(d)
		} else {
			_date.value = ''
			maskedModel.value = ''
		}
	}

	// Immediately sync value during setup so SSR render has populated maskedModel
	syncValue(props.modelValue || props.day)

	onMounted(() => {
		syncValue(props.modelValue || props.day)
		if (props.isOpen) {
			calendarShow.value = props.isOpen
		}
	})

	// Watch for external changes to day prop
	watch(() => props.day, (newDay) => {
		if (newDay !== undefined) {
			const d1 = (newDay && (newDay instanceof Date || typeof newDay === 'string'))
				? (newDay instanceof Date ? newDay.getTime() : new Date(newDay).getTime())
				: 0
			const d2 = _date.value instanceof Date ? _date.value.getTime() : new Date(_date.value || '').getTime()

			if (d1 !== d2 || (!newDay && _date.value)) {
				syncValue(newDay)
			}
		}
	})

	// Watch for external changes to modelValue prop
	watch(() => props.modelValue, (newVal) => {
		if (newVal !== undefined) {
			const d1 = (newVal && (newVal instanceof Date || typeof newVal === 'string'))
				? (newVal instanceof Date ? newVal.getTime() : new Date(newVal).getTime())
				: 0
			const d2 = _date.value instanceof Date ? _date.value.getTime() : new Date(_date.value || '').getTime()

			if (d1 !== d2 || (!newVal && _date.value)) {
				syncValue(newVal)
			}
		}
	})

	watch(() => props.isOpen, (newVal) => {
		calendarShow.value = !!newVal
	})

	// Watch for format changes
	watch(() => props.format, () => {
		if (_date.value && _date.value !== '') {
			const d = _date.value instanceof Date ? _date.value : new Date(_date.value)
			if (!isNaN(d.getTime())) {
				maskedModel.value = formatDate(d)
			}
		}
	})

	const calendarDay = computed(() => {
		const val = props.modelValue || props.day
		if (val) {
			return val
		}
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
