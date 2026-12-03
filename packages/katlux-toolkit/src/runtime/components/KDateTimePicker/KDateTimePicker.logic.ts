import { ref, watch, onMounted, getCurrentInstance, computed, type PropType } from 'vue'
import { isValidCalendarDate, parseDateValue } from '../KDatePicker/KDatePicker.logic'
import type {
	IMarkedDay,
	IDefinedDay,
	KDateTimePickerProps,
} from '@katlux/toolkit/types'

export type { KDateTimePickerProps } from '@katlux/toolkit/types'

export const KDateTimePickerDefaultProps = {
	label: {
		type: String,
		default: '',
	},
	format: {
		type: String,
		default: 'MM-DD-YYYY HH:mm',
	},
	timeFormat: {
		type: String,
		default: 'HH:mm',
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
	timeStep: {
		type: Number,
		default: 30,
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
		type: String as PropType<KDateTimePickerProps['validation']>,
		default: null,
		validator: (value: string) => [null, 'success', 'warning', 'error'].includes(value)
	},
	validationText: {
		type: String,
		default: ''
	}
}

export function useKDateTimePickerLogic(props: KDateTimePickerProps) {
	const _date = ref<Date | string>('')
	const _time = ref<string>('')
	const maskedModel = ref<string>('')
	const calendarShow = ref(false)

	// Watch maskedModel to sync back when user types
	watch(maskedModel, (newVal) => {
		if (newVal === '') {
			if (_date.value !== '') {
				_date.value = ''
				_time.value = ''
			}
			return
		}

		// Try to parse the raw value based on the format
		const format = props.format || 'MM-DD-YYYY HH:mm'
		if (newVal.trim().length !== format.length) return
		let day = '', month = '', year = '', hours = '', minutes = ''

		let rawIdx = 0
		for (let i = 0; i < format.length; i++) {
			const char = format[i]
			if (char === 'M') {
				month += newVal[rawIdx] || ''
				rawIdx++
			} else if (char === 'D') {
				day += newVal[rawIdx] || ''
				rawIdx++
			} else if (char === 'Y') {
				year += newVal[rawIdx] || ''
				rawIdx++
			} else if (char === 'H') {
				hours += newVal[rawIdx] || ''
				rawIdx++
			} else if (char === 'm') {
				minutes += newVal[rawIdx] || ''
				rawIdx++
			} else {
				if (newVal[rawIdx] !== char) return
				rawIdx++
			}
		}

		if (/^\d{2}$/.test(month) && /^\d{2}$/.test(day) && /^\d{4}$/.test(year)) {
			const y = parseInt(year, 10)
			const m = parseInt(month, 10)
			const dNum = parseInt(day, 10)
			if (!isValidCalendarDate(y, m, dNum)) return
			const d = new Date(y, m - 1, dNum)
			if (y < 100) d.setFullYear(y)
			if (/^\d{2}$/.test(hours) && /^\d{2}$/.test(minutes)) {
				const h = parseInt(hours, 10)
				const min = parseInt(minutes, 10)
				if (h < 0 || h > 23 || min < 0 || min > 59) return
				d.setHours(h, min, 0, 0)
			}
			if (!isNaN(d.getTime())) {
				const oldTime = _date.value instanceof Date ? _date.value.getTime() : (parseDateValue(_date.value, props.format?.split(' ')[0])?.getTime() ?? NaN)
				if (d.getTime() !== oldTime) {
					_date.value = d
					if (/^\d{2}$/.test(hours) && /^\d{2}$/.test(minutes)) {
						_time.value = `${hours}:${minutes}`
					}
				}
			}
		}
	})

	const textboxClicked = () => {
		calendarShow.value = true
	}

	const dateSelected = (date: Date) => {
		const newDate = new Date(date)
		if (_time.value) {
			const [h, m] = _time.value.split(':').map(Number)
			newDate.setHours(h)
			newDate.setMinutes(m)
		} else {
			_time.value = '00:00'
			newDate.setHours(0)
			newDate.setMinutes(0)
		}
		_date.value = newDate
		updateMaskedModel()
	}

	const timeSelected = (time: string) => {
		_time.value = time
		if (_date.value) {
			const current = _date.value instanceof Date ? _date.value : new Date(_date.value)
			const newDate = new Date(current)
			const [h, m] = time.split(':').map(Number)
			newDate.setHours(h)
			newDate.setMinutes(m)
			_date.value = newDate
		}
		updateMaskedModel()
		calendarShow.value = false
	}

	const updateMaskedModel = () => {
		if (_date.value) {
			const dateFormat = props.format?.split(' ')[0] || 'MM-DD-YYYY'
			const d = _date.value instanceof Date ? _date.value : parseDateValue(_date.value, dateFormat)
			if (d && !isNaN(d.getTime())) {
				const dateStr = formatDate(d)
				const timeStr = _time.value || '00:00'
				maskedModel.value = `${dateStr} ${timeStr}`
			}
		} else {
			maskedModel.value = ''
		}
	}

	const formatDate = (date: Date): string => {
		const day = date.getDate().toString().padStart(2, '0')
		const month = (date.getMonth() + 1).toString().padStart(2, '0')
		const year = date.getFullYear()

		const dateFormat = props.format?.split(' ')[0] || 'MM-DD-YYYY'
		let formattedDate = dateFormat
		formattedDate = formattedDate.replace('DD', day)
		formattedDate = formattedDate.replace('MM', month)
		formattedDate = formattedDate.replace('YYYY', year.toString())

		return formattedDate
	}

	const calendarDay = computed(() => {
		const val = props.modelValue || props.day
		if (val) {
			return val
		}
		return new Date()
	})

	const syncValue = (val: Date | string | undefined) => {
		if (val === undefined || val === null || val === '') {
			_date.value = ''
			_time.value = ''
			maskedModel.value = ''
			return
		}

		if (val instanceof Date) {
			_date.value = val
			const h = val.getHours().toString().padStart(2, '0')
			const m = val.getMinutes().toString().padStart(2, '0')
			_time.value = `${h}:${m}`
		} else if (typeof val === 'string') {
			if (val.includes(' ')) {
				const parts = val.split(' ')
				_date.value = parts[0]
				_time.value = parts[1]
			} else if (val.includes(':')) {
				_time.value = val
			} else {
				_date.value = val
			}
		}
		updateMaskedModel()
	}

	// Immediately sync value during setup so SSR render has populated maskedModel
	syncValue(props.modelValue || props.day)

	if (getCurrentInstance()) {
		onMounted(() => {
			syncValue(props.modelValue || props.day)
			if (props.isOpen) {
				calendarShow.value = props.isOpen
			}
		})
	}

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

	watch(() => props.isOpen, (newVal) => {
		calendarShow.value = !!newVal
	})

	// Watch for format changes
	watch(() => props.format, () => {
		updateMaskedModel()
	})

	return {
		_date,
		_time,
		maskedModel,
		calendarShow,
		calendarDay,
		textboxClicked,
		dateSelected,
		timeSelected,
	}
}
