import { ref, watch, onMounted, getCurrentInstance, computed, type PropType } from 'vue'
import { useKatluxI18n } from '../../composables/useKatluxI18n'
import { expandAllRecurringDaysForRange } from '../KCalendar/recurringUtils'
import {
	isValidCalendarDate,
	parseSingleDate,
	parseSingleDateOnly,
	toDateOnlyString,
	parseDateValue,
	areDateValuesEqual,
} from './dateParsing'
import type {
	IMarkedDay,
	IDefinedDay,
	IDatePickerQuickPreset,
	TDatePickerValueMode,
	KDatePickerProps,
} from '@katlux/toolkit/types'

export type {
	IDatePickerQuickPreset,
	TDatePickerValueMode,
	IDateParts,
	KDatePickerProps,
} from '@katlux/toolkit/types'

export {
	isValidCalendarDate,
	formatCalendarDateOnly,
	parseSingleDate,
	parseSingleDateOnly,
	toDateOnlyString,
	parseDateValue,
	areDateValuesEqual,
} from './dateParsing'

export const defaultQuickPresets: IDatePickerQuickPreset[] = [
	{ id: 'today', label: 'Today' },
	{ id: 'yesterday', label: 'Yesterday' },
	{ id: 'last7Days', label: 'Last 7 Days' },
	{ id: 'last30Days', label: 'Last 30 Days' },
	{ id: 'thisMonth', label: 'This Month' },
]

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
	valueMode: {
		type: String as PropType<TDatePickerValueMode>,
		default: 'date',
		validator: (value: string) => ['date', 'date-only'].includes(value),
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
	min: {
		type: [Date, String] as PropType<Date | string | null>,
		default: null,
	},
	max: {
		type: [Date, String] as PropType<Date | string | null>,
		default: null,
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

export function useKDatePickerLogic(props: KDatePickerProps) {
	const { t } = useKatluxI18n()
	const _date = ref<Date | string | (Date | string | null)[]>(props.range ? [] : '')
	const maskedModel = ref<string>('')
	const calendarShow = ref(false)
	const isDateOnly = () => props.valueMode === 'date-only'
	const quickPresets: IDatePickerQuickPreset[] = defaultQuickPresets.map((preset) => ({
		...preset,
		label: t(preset.label),
	}))

	const resolveBoundDate = (val: Date | string | null | undefined): Date | null => {
		if (val === undefined || val === null || val === '') return null
		return parseDateValue(val) ?? parseDateValue(val, props.format)
	}

	const normalizeBoundForCalendar = (val: Date | string | null | undefined): Date | string | null | undefined => {
		if (val === undefined || val === null || val === '') return val
		if (typeof val === 'string' && !parseDateValue(val)) {
			return parseDateValue(val, props.format) ?? val
		}
		return val
	}

	const calendarMin = computed(() => normalizeBoundForCalendar(props.min))
	const calendarMax = computed(() => normalizeBoundForCalendar(props.max))

	const isDateDisabled = (dateOrStr: Date | string): boolean => {
		const date = dateOrStr instanceof Date ? dateOrStr : resolveBoundDate(dateOrStr)
		if (!date || isNaN(date.getTime())) return true

		const y = date.getFullYear()
		const m = date.getMonth()
		const dNum = date.getDate()
		const curTime = new Date(y, m, dNum).getTime()

		const minParsed = resolveBoundDate(props.min)
		if (minParsed) {
			const minTime = new Date(minParsed.getFullYear(), minParsed.getMonth(), minParsed.getDate()).getTime()
			if (curTime < minTime) return true
		}

		const maxParsed = resolveBoundDate(props.max)
		if (maxParsed) {
			const maxTime = new Date(maxParsed.getFullYear(), maxParsed.getMonth(), maxParsed.getDate()).getTime()
			if (curTime > maxTime) return true
		}

		const disabledEntries = [...(props.definedDays || []), ...(props.markedDays || [])].filter(
			(entry) => Boolean(entry.dayStyle?.isDisabled)
		)
		if (disabledEntries.length > 0) {
			const monthStart = new Date(y, m, 1)
			const monthEnd = new Date(y, m + 1, 0, 23, 59, 59, 999)
			const recurringEntries: (IDefinedDay | IMarkedDay)[] = []

			for (const entry of disabledEntries) {
				const dateVal = entry.date
				if (dateVal && typeof dateVal === 'object' && 'recurringRules' in dateVal) {
					recurringEntries.push(entry)
				} else {
					const parsed = resolveBoundDate(dateVal as Date | string)
					if (parsed && parsed.getFullYear() === y && parsed.getMonth() === m && parsed.getDate() === dNum) {
						return true
					}
				}
			}

			if (recurringEntries.length > 0) {
				const expanded = expandAllRecurringDaysForRange(monthStart, monthEnd, recurringEntries)
				if (expanded.some((item) => {
					const parsed = item.date instanceof Date ? item.date : resolveBoundDate(item.date as string)
					return Boolean(parsed && parsed.getFullYear() === y && parsed.getMonth() === m && parsed.getDate() === dNum)
				})) {
					return true
				}
			}
		}

		return false
	}

	const effectiveMask = computed(() => {
		return props.range ? `${props.format} - ${props.format}` : props.format
	})

	const effectivePlaceholder = computed(() => {
		return props.placeholder || (props.range ? `${props.format} - ${props.format}` : props.format)
	})

	const formatParts = (year: number, month: number, day: number): string => {
		let formattedDate = props.format
		formattedDate = formattedDate.replace('DD', day.toString().padStart(2, '0'))
		formattedDate = formattedDate.replace('MM', month.toString().padStart(2, '0'))
		formattedDate = formattedDate.replace('YYYY', year.toString().padStart(4, '0'))
		return formattedDate
	}

	const formatDate = (dateOrStr: Date | string): string => {
		if (typeof dateOrStr === 'string') {
			const match = dateOrStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
			if (match) {
				const y = parseInt(match[1], 10)
				const m = parseInt(match[2], 10)
				const d = parseInt(match[3], 10)
				if (isValidCalendarDate(y, m, d)) {
					return formatParts(y, m, d)
				}
			}
			const parsed = parseDateValue(dateOrStr, props.format)
			if (!parsed) return ''
			return formatParts(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate())
		}
		return formatParts(dateOrStr.getFullYear(), dateOrStr.getMonth() + 1, dateOrStr.getDate())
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
				if (isDateOnly()) {
					const s1 = parseSingleDateOnly(parts[0].trim(), props.format)
					const s2 = parseSingleDateOnly(parts[1].trim(), props.format)
					if (s1 && s2) {
						const start = s1 <= s2 ? s1 : s2
						const end = s1 <= s2 ? s2 : s1
						if (isDateDisabled(start) || isDateDisabled(end)) return
						if (!areDateValuesEqual(_date.value, [start, end], 'date-only')) {
							_date.value = [start, end]
						}
					}
				} else {
					const d1 = parseSingleDate(parts[0].trim(), props.format)
					const d2 = parseSingleDate(parts[1].trim(), props.format)
					if (d1 && d2) {
						const start = d1.getTime() <= d2.getTime() ? d1 : d2
						const end = d1.getTime() <= d2.getTime() ? d2 : d1
						if (isDateDisabled(start) || isDateDisabled(end)) return
						if (!areDateValuesEqual(_date.value, [start, end], props.valueMode, props.format)) {
							_date.value = [start, end]
						}
					}
				}
			}
			return
		}

		// Single mode parsing
		if (isDateOnly()) {
			const s = parseSingleDateOnly(newVal, props.format)
			if (s && !isDateDisabled(s) && _date.value !== s) {
				_date.value = s
			}
			return
		}

		const d = parseSingleDate(newVal, props.format)
		if (d && !isDateDisabled(d)) {
			const oldParsed = parseDateValue(_date.value, props.format)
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
		if (isDateDisabled(date)) return
		if (isDateOnly()) {
			const ymd = toDateOnlyString(date)
			if (!ymd) return
			if (props.range) {
				if (!Array.isArray(_date.value) || _date.value.length === 0 || (_date.value.length === 2 && _date.value[0] && _date.value[1])) {
					_date.value = [ymd, null]
					maskedModel.value = `${formatDate(ymd)} - `
					calendarShow.value = true
				} else {
					let start = toDateOnlyString(_date.value[0]) || ymd
					let end = ymd
					if (end < start) {
						const temp = start
						start = end
						end = temp
					}
					const rangeResult: [string, string] = [start, end]
					_date.value = rangeResult
					maskedModel.value = `${formatDate(start)} - ${formatDate(end)}`
					calendarShow.value = false
				}
			} else {
				_date.value = ymd
				maskedModel.value = formatDate(ymd)
				calendarShow.value = false
			}
			return
		}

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

		if (isDateDisabled(start) || isDateDisabled(end)) {
			return
		}

		if (isDateOnly()) {
			const startStr = toDateOnlyString(start)!
			const endStr = toDateOnlyString(end)!
			_date.value = [startStr, endStr]
			maskedModel.value = `${formatDate(startStr)} - ${formatDate(endStr)}`
			calendarShow.value = false
			return
		}

		const rangeResult: [Date, Date] = [start, end]
		_date.value = rangeResult
		maskedModel.value = `${formatDate(start)} - ${formatDate(end)}`
		calendarShow.value = false
	}

	const syncValue = (val: Date | string | (Date | string | null)[] | null | undefined) => {
		if (val === undefined || val === null || val === '') {
			_date.value = props.range ? [] : ''
			maskedModel.value = ''
			return
		}

		if (props.range) {
			if (Array.isArray(val) && val.length >= 2 && val[0] && val[1]) {
				if (isDateOnly()) {
					const s1 = toDateOnlyString(val[0], props.format)
					const s2 = toDateOnlyString(val[1], props.format)
					if (s1 && s2) {
						_date.value = [s1, s2]
						maskedModel.value = `${formatDate(s1)} - ${formatDate(s2)}`
						return
					}
				} else {
					const d1 = parseDateValue(val[0], props.format)
					const d2 = parseDateValue(val[1], props.format)
					if (d1 && d2) {
						_date.value = [d1, d2]
						maskedModel.value = `${formatDate(d1)} - ${formatDate(d2)}`
						return
					}
				}
			}
			_date.value = []
			maskedModel.value = ''
			return
		}

		if (isDateOnly()) {
			const s = toDateOnlyString(val, props.format)
			if (s) {
				_date.value = s
				maskedModel.value = formatDate(s)
			} else {
				_date.value = ''
				maskedModel.value = ''
			}
			return
		}

		const d = parseDateValue(val, props.format)
		if (d) {
			_date.value = d
			maskedModel.value = formatDate(d)
		} else {
			_date.value = ''
			maskedModel.value = ''
		}
	}

	// Immediately sync value during setup so SSR render has populated maskedModel
	syncValue(props.modelValue !== undefined ? props.modelValue : props.day)

	if (getCurrentInstance()) {
		onMounted(() => {
			const initVal = props.modelValue !== undefined ? props.modelValue : props.day
			if (!areDateValuesEqual(initVal, _date.value, props.valueMode, props.format)) {
				syncValue(initVal)
			}
			if (props.isOpen) {
				calendarShow.value = props.isOpen
			}
		})
	}

	// Watch for external changes to day prop
	watch(() => props.day, (newDay) => {
		if (newDay !== undefined && !areDateValuesEqual(newDay, _date.value, props.valueMode, props.format)) {
			syncValue(newDay)
		}
	})

	// Watch for external changes to modelValue prop
	watch(() => props.modelValue, (newVal) => {
		if (newVal !== undefined && !areDateValuesEqual(newVal, _date.value, props.valueMode, props.format)) {
			syncValue(newVal)
		}
	})

	watch(() => props.valueMode, () => {
		const activeVal = props.modelValue !== undefined ? props.modelValue : props.day
		syncValue(activeVal !== undefined ? activeVal : _date.value)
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
			if (isDateOnly()) {
				const s1 = toDateOnlyString(_date.value[0], props.format)
				const s2 = toDateOnlyString(_date.value[1], props.format)
				if (s1 && s2) {
					expectedMasked = `${formatDate(s1)} - ${formatDate(s2)}`
				}
			} else {
				const d1 = parseDateValue(_date.value[0], props.format)
				const d2 = parseDateValue(_date.value[1], props.format)
				if (d1 && d2) {
					expectedMasked = `${formatDate(d1)} - ${formatDate(d2)}`
				}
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
				if (isDateOnly()) {
					const s1 = toDateOnlyString(_date.value[0], props.format)
					const s2 = toDateOnlyString(_date.value[1], props.format)
					if (s1 && s2) {
						maskedModel.value = `${formatDate(s1)} - ${formatDate(s2)}`
					}
				} else {
					const d1 = parseDateValue(_date.value[0], props.format)
					const d2 = parseDateValue(_date.value[1], props.format)
					if (d1 && d2) {
						maskedModel.value = `${formatDate(d1)} - ${formatDate(d2)}`
					}
				}
			}
		} else if (_date.value && _date.value !== '') {
			if (isDateOnly()) {
				const s = toDateOnlyString(_date.value, props.format)
				if (s) {
					maskedModel.value = formatDate(s)
				}
			} else {
				const d = parseDateValue(_date.value, props.format)
				if (d) {
					maskedModel.value = formatDate(d)
				}
			}
		}
	})

	const calendarDay = computed(() => {
		const val = props.modelValue !== undefined ? props.modelValue : props.day
		if (val) {
			const candidate = Array.isArray(val) ? val[0] : val
			if (candidate) {
				if (isDateOnly()) {
					const parsed = toDateOnlyString(candidate, props.format)
					if (parsed) return parsed
				} else {
					const parsed = parseDateValue(candidate, props.format)
					if (parsed) return parsed
				}
			}
		}
		if (Array.isArray(_date.value) && _date.value[0]) {
			return _date.value[0]
		}
		if (!Array.isArray(_date.value) && _date.value) {
			return _date.value
		}
		return new Date()
	})

	return {
		_date,
		maskedModel,
		calendarShow,
		calendarDay,
		calendarMin,
		calendarMax,
		effectiveMask,
		effectivePlaceholder,
		quickPresets,
		applyQuickPreset,
		textboxClicked,
		dateSelected,
		reconcileIncompleteRange,
		formatDate,
		isDateDisabled
	}
}
