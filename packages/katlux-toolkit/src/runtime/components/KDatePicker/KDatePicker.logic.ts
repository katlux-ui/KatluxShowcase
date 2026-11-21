import { ref, watch, onMounted, computed, type PropType } from 'vue'
import type {
	IMarkedDay,
	IDefinedDay,
} from '../KCalendar/types'

export interface IDatePickerQuickPreset {
	id: string
	label: string
}

export const defaultQuickPresets: IDatePickerQuickPreset[] = [
	{ id: 'today', label: 'Today' },
	{ id: 'yesterday', label: 'Yesterday' },
	{ id: 'last7Days', label: 'Last 7 Days' },
	{ id: 'last30Days', label: 'Last 30 Days' },
	{ id: 'thisMonth', label: 'This Month' },
]

export interface KDatePickerProps {
	label?: string
	format: string
	day?: Date | string | (Date | string | null)[]
	modelValue?: Date | string | (Date | string | null)[]
	isOpen?: boolean
	showClear?: boolean
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	teleportTo?: string
	placeholder?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	align?: 'left' | 'right'
	range?: boolean
	viewCount?: number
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
		type: [Date, String, Array] as PropType<Date | string | (Date | string | null)[]>,
		default: undefined,
	},
	modelValue: {
		type: [Date, String, Array] as PropType<Date | string | (Date | string | null)[]>,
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
	},
	range: {
		type: Boolean,
		default: false,
	},
	viewCount: {
		type: Number,
		default: undefined,
	}
}

export function parseSingleDate(str: string, format: string): Date | null {
	if (!str || !format) return null
	let day = '', month = '', year = ''

	for (let i = 0; i < format.length; i++) {
		const char = format[i]
		if (char === 'M') {
			month += str[i] || ''
		} else if (char === 'D') {
			day += str[i] || ''
		} else if (char === 'Y') {
			year += str[i] || ''
		}
	}

	if (month.length === 2 && day.length === 2 && year.length === 4) {
		const d = new Date(parseInt(year, 10), parseInt(month, 10) - 1, parseInt(day, 10))
		if (!isNaN(d.getTime())) {
			return d
		}
	}
	return null
}

export function parseDateValue(val: any): Date | null {
	if (!val) return null
	if (val instanceof Date) return isNaN(val.getTime()) ? null : val
	if (typeof val === 'string' || val instanceof String) {
		const str = val.toString().trim()
		const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/)
		if (isoMatch) {
			const d = new Date(parseInt(isoMatch[1], 10), parseInt(isoMatch[2], 10) - 1, parseInt(isoMatch[3], 10))
			return isNaN(d.getTime()) ? null : d
		}
	}
	const d = new Date(val)
	return isNaN(d.getTime()) ? null : d
}

export function areDateValuesEqual(a: any, b: any): boolean {
	if (Array.isArray(a) && Array.isArray(b)) {
		if (a.length !== b.length) return false
		return a.every((item, i) => areDateValuesEqual(item, b[i]))
	}
	if (!a && !b) return true
	if (!a || !b) return false
	const d1 = parseDateValue(a)
	const d2 = parseDateValue(b)
	if (d1 && d2) return d1.getTime() === d2.getTime()
	return false
}

export function useKDatePickerLogic(props: KDatePickerProps) {
	const _date = ref<any>(props.range ? [] : '')
	const maskedModel = ref<string>('')
	const calendarShow = ref(false)

	const effectiveMask = computed(() => {
		return props.range ? `${props.format} - ${props.format}` : props.format
	})

	const effectivePlaceholder = computed(() => {
		return props.placeholder || (props.range ? `${props.format} - ${props.format}` : props.format)
	})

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

	// Watch maskedModel to sync back to _date when user types
	watch(maskedModel, (newVal) => {
		if (!newVal || newVal.trim() === '') {
			if (props.range) {
				if (!Array.isArray(_date.value) || _date.value.length > 0) {
					_date.value = []
				}
			} else {
				if (_date.value !== '') {
					_date.value = ''
				}
			}
			return
		}

		if (props.range) {
			const parts = newVal.split(/\s+-\s+/)
			if (parts.length === 2 && parts[0] && parts[1]) {
				const d1 = parseSingleDate(parts[0].trim(), props.format)
				const d2 = parseSingleDate(parts[1].trim(), props.format)
				if (d1 && d2) {
					const start = d1.getTime() <= d2.getTime() ? d1 : d2
					const end = d1.getTime() <= d2.getTime() ? d2 : d1
					if (!areDateValuesEqual(_date.value, [start, end])) {
						_date.value = [start, end]
					}
				}
			}
			return
		}

		// Single mode parsing
		const d = parseSingleDate(newVal, props.format)
		if (d) {
			const oldParsed = parseDateValue(_date.value)
			const oldTime = oldParsed ? oldParsed.getTime() : NaN
			if (d.getTime() !== oldTime) {
				_date.value = d
			}
		}
	})

	const textboxClicked = () => {
		calendarShow.value = true
	}

	const dateSelected = (date: Date) => {
		if (props.range) {
			if (!Array.isArray(_date.value) || _date.value.length === 0 || (_date.value.length === 2 && _date.value[0] && _date.value[1])) {
				// Starting a new range selection
				_date.value = [date, null]
				maskedModel.value = `${formatDate(date)} - `
				calendarShow.value = true
			} else {
				// Completing range selection
				let start = _date.value[0] as Date
				let end = date
				if (end.getTime() < start.getTime()) {
					const temp = start
					start = end
					end = temp
				}
				const rangeResult: [Date, Date] = [start, end]
				_date.value = rangeResult
				maskedModel.value = `${formatDate(start)} - ${formatDate(end)}`
				calendarShow.value = false
			}
		} else {
			_date.value = date
			const formatted = formatDate(date)
			maskedModel.value = formatted
			calendarShow.value = false
		}
	}

	const applyQuickPreset = (presetId: string) => {
		const now = new Date()
		const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
		let start: Date
		let end: Date

		switch (presetId) {
			case 'today':
				start = today
				end = today
				break
			case 'yesterday': {
				const yest = new Date(today)
				yest.setDate(yest.getDate() - 1)
				start = yest
				end = yest
				break
			}
			case 'last7Days': {
				const past7 = new Date(today)
				past7.setDate(past7.getDate() - 6)
				start = past7
				end = today
				break
			}
			case 'last30Days': {
				const past30 = new Date(today)
				past30.setDate(past30.getDate() - 29)
				start = past30
				end = today
				break
			}
			case 'thisMonth': {
				start = new Date(today.getFullYear(), today.getMonth(), 1)
				end = new Date(today.getFullYear(), today.getMonth() + 1, 0)
				break
			}
			default:
				return
		}

		const rangeResult: [Date, Date] = [start, end]
		_date.value = rangeResult
		maskedModel.value = `${formatDate(start)} - ${formatDate(end)}`
		calendarShow.value = false
	}

	const syncValue = (val: any) => {
		if (val === undefined || val === null || val === '') {
			_date.value = props.range ? [] : ''
			maskedModel.value = ''
			return
		}

		if (props.range) {
			if (Array.isArray(val) && val.length >= 2 && val[0] && val[1]) {
				const d1 = parseDateValue(val[0])
				const d2 = parseDateValue(val[1])
				if (d1 && d2) {
					_date.value = [d1, d2]
					maskedModel.value = `${formatDate(d1)} - ${formatDate(d2)}`
					return
				}
			}
			_date.value = []
			maskedModel.value = ''
			return
		}

		const d = parseDateValue(val)
		if (d) {
			_date.value = val
			maskedModel.value = formatDate(d)
		} else {
			_date.value = ''
			maskedModel.value = ''
		}
	}

	// Immediately sync value during setup so SSR render has populated maskedModel
	syncValue(props.modelValue !== undefined ? props.modelValue : props.day)

	onMounted(() => {
		const initVal = props.modelValue !== undefined ? props.modelValue : props.day
		if (!areDateValuesEqual(initVal, _date.value)) {
			syncValue(initVal)
		}
		if (props.isOpen) {
			calendarShow.value = props.isOpen
		}
	})

	// Watch for external changes to day prop
	watch(() => props.day, (newDay) => {
		if (newDay !== undefined && !areDateValuesEqual(newDay, _date.value)) {
			syncValue(newDay)
		}
	})

	// Watch for external changes to modelValue prop
	watch(() => props.modelValue, (newVal) => {
		if (newVal !== undefined && !areDateValuesEqual(newVal, _date.value)) {
			syncValue(newVal)
		}
	})

	watch(() => props.isOpen, (newVal) => {
		calendarShow.value = !!newVal
	})

	const reconcileIncompleteRange = () => {
		if (!props.range) return
		const isIncompleteDate =
			Array.isArray(_date.value) &&
			_date.value.length === 2 &&
			(!_date.value[0] || !_date.value[1])

		let expectedMasked = ''
		if (Array.isArray(_date.value) && _date.value.length === 2 && _date.value[0] && _date.value[1]) {
			const d1 = parseDateValue(_date.value[0])
			const d2 = parseDateValue(_date.value[1])
			if (d1 && d2) {
				expectedMasked = `${formatDate(d1)} - ${formatDate(d2)}`
			}
		}

		if (isIncompleteDate || maskedModel.value !== expectedMasked) {
			syncValue(props.modelValue !== undefined ? props.modelValue : props.day)
		}
	}

	watch(calendarShow, (newVal, oldVal) => {
		if (oldVal === true && newVal === false) {
			reconcileIncompleteRange()
		}
	})

	// Watch for format changes
	watch(() => props.format, () => {
		if (props.range) {
			if (Array.isArray(_date.value) && _date.value.length === 2 && _date.value[0] && _date.value[1]) {
				const d1 = parseDateValue(_date.value[0])
				const d2 = parseDateValue(_date.value[1])
				if (d1 && d2) {
					maskedModel.value = `${formatDate(d1)} - ${formatDate(d2)}`
				}
			}
		} else if (_date.value && _date.value !== '') {
			const d = parseDateValue(_date.value)
			if (d) {
				maskedModel.value = formatDate(d)
			}
		}
	})

	const calendarDay = computed(() => {
		const val = props.modelValue !== undefined ? props.modelValue : props.day
		if (val) {
			if (Array.isArray(val)) {
				if (val[0]) return val[0]
			} else {
				return val
			}
		}
		if (Array.isArray(_date.value) && _date.value[0]) {
			return _date.value[0]
		}
		return new Date()
	})

	return {
		_date,
		maskedModel,
		calendarShow,
		calendarDay,
		effectiveMask,
		effectivePlaceholder,
		quickPresets: defaultQuickPresets,
		applyQuickPreset,
		textboxClicked,
		dateSelected,
		reconcileIncompleteRange,
		formatDate
	}
}
