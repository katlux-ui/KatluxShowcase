import { watch, ref, computed, onMounted, type PropType } from 'vue'
import type { IMarkedDay, IDefinedDay } from './types'
import { expandAllRecurringDaysForRange } from './recurringUtils'

export interface KCalendarProps {
	view?: string
	viewCount?: number
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	day?: Date | String
	selectedDay?: Date | String
	modelValue?: Date | String
}

export interface KCalendarEmits {
	(e: 'update:selectedDay', value: Date | String): void
	(e: 'update:modelValue', value: Date | String): void
	(e: 'dayClicked', date: Date, marked: IMarkedDay[]): void
}

export const KCalendarDefaultProps = {
	view: {
		type: String,
		default: 'month',
		validator: (value: string) => ['month', 'week'].includes(value),
	},
	viewCount: {
		type: Number,
		default: 1,
	},
	definedDays: {
		type: Array as PropType<IDefinedDay[]>,
		default: () => [],
	},
	markedDays: {
		type: Array as PropType<IMarkedDay[]>,
		default: () => [],
	},
	day: {
		type: [Date, String] as PropType<Date | String>,
		required: false,
	},
	selectedDay: {
		type: [Date, String] as PropType<Date | String>,
		default: null,
	},
	modelValue: {
		type: [Date, String] as PropType<Date | String>,
		default: undefined,
	},
}

export function useKCalendarLogic(props: KCalendarProps, emit: KCalendarEmits) {
	const initialDay = (props.modelValue !== undefined ? props.modelValue : props.selectedDay) || ''
	const monthSelectedDay = ref<Date | String>(initialDay)
	const actualMonth = ref()
	const actualWeek = ref()
	const actualYear = ref()

	const currentView = computed(() => props.view ?? 'month')

	const activeDate = ref<Date>(new Date())

	function initViewFromDate(dateInput: Date | String | undefined | null) {
		if (!dateInput) return false
		const date: Date = typeof dateInput === 'string' ? new Date(dateInput as string) : dateInput as Date
		if (!isNaN(date.getTime())) {
			actualMonth.value = date.getMonth() + 1
			actualYear.value = date.getFullYear()
			activeDate.value = new Date(date)
			return true
		}
		return false
	}

	watch(
		() => props.day,
		(newVal) => {
			if (!newVal) return
			initViewFromDate(newVal)
		},
		{ immediate: true }
	)

	watch(
		() => props.modelValue !== undefined ? props.modelValue : props.selectedDay,
		(newValue) => {
			monthSelectedDay.value = newValue ?? ''
			// If the calendar view hasn't been set yet (no day prop), sync view to selectedDay / modelValue
			if (!props.day && actualYear.value === undefined) {
				initViewFromDate(newValue)
			}
		},
		{ immediate: true }
	)

	watch(
		() => monthSelectedDay.value,
		(newValue) => {
			if (newValue !== props.selectedDay)
				emit('update:selectedDay', newValue)
			if (newValue !== props.modelValue)
				emit('update:modelValue', newValue)
		},
		{ flush: 'sync' }
	)

	onMounted(() => {
		monthSelectedDay.value = (props.modelValue !== undefined ? props.modelValue : props.selectedDay) || ''
		// Final fallback: ensure year/month are always valid
		if (actualYear.value === undefined) {
			const now = new Date()
			actualMonth.value = now.getMonth() + 1
			actualYear.value = now.getFullYear()
			activeDate.value = now
		}
	})

	const months = [
		'January', 'February', 'March', 'April', 'May', 'June',
		'July', 'August', 'September', 'October', 'November', 'December',
	]

	function showingMonth(monthIndex: number) {
		let month = actualMonth.value + (monthIndex - 1)
		if (month > 12) {
			month = ((month - 1) % 12) + 1
		} else if (month < 1) {
			month = 12 + (month % 12)
		}
		return month
	}

	function showingYear(monthIndex: number) {
		let year = actualYear.value
		let month = actualMonth.value + (monthIndex - 1)

		if (month > 12) {
			year += Math.floor((month - 1) / 12)
		} else if (month < 1) {
			year -= Math.ceil((1 - month) / 12)
		}

		return year
	}

	function getExpandedDefinedDays(monthIndex: number) {
		const start = new Date(
			showingYear(monthIndex),
			showingMonth(monthIndex) - 1,
			1
		)
		const end = new Date(
			showingYear(monthIndex),
			showingMonth(monthIndex),
			0
		)
		return expandAllRecurringDaysForRange(start, end, props.definedDays || [])
	}

	function getExpandedMarkedDays(monthIndex: number) {
		const start = new Date(
			showingYear(monthIndex),
			showingMonth(monthIndex) - 1,
			1
		)
		const end = new Date(
			showingYear(monthIndex),
			showingMonth(monthIndex),
			0
		)
		return expandAllRecurringDaysForRange(start, end, props.markedDays || [])
	}

	function getDayMark(date: Date): IMarkedDay[] {
		if (!(date instanceof Date) || isNaN(date.getTime())) return []
		const start = new Date(date.getFullYear(), date.getMonth(), 1)
		const end = new Date(date.getFullYear(), date.getMonth() + 1, 0)
		const expandedMarked = expandAllRecurringDaysForRange(start, end, props.markedDays || [])
		const expandedDefined = expandAllRecurringDaysForRange(start, end, props.definedDays || [])
		const allDays = [...expandedDefined, ...expandedMarked]

		const targetYear = date.getFullYear()
		const targetMonth = date.getMonth()
		const targetDay = date.getDate()

		return allDays.filter((markedDay) => {
			const d = typeof markedDay.date === 'string' ? new Date(markedDay.date) : markedDay.date
			if (!(d instanceof Date) || isNaN(d.getTime())) return false
			return (
				d.getFullYear() === targetYear &&
				d.getMonth() === targetMonth &&
				d.getDate() === targetDay
			)
		})
	}

	function dayClicked(date: Date) {
		monthSelectedDay.value = date
		emit('dayClicked', date, getDayMark(date))
	}

	function goToPrev() {
		if (props.view === 'week') {
			const d = new Date(activeDate.value)
			d.setDate(d.getDate() - 7)
			activeDate.value = d
			actualMonth.value = d.getMonth() + 1
			actualYear.value = d.getFullYear()
			return
		}

		let newMonth = actualMonth.value - (props.viewCount || 1)
		let newYear = actualYear.value
		while (newMonth < 1) {
			newMonth += 12
			newYear--
		}
		actualMonth.value = newMonth
		actualYear.value = newYear
	}

	function goToNext() {
		if (props.view === 'week') {
			const d = new Date(activeDate.value)
			d.setDate(d.getDate() + 7)
			activeDate.value = d
			actualMonth.value = d.getMonth() + 1
			actualYear.value = d.getFullYear()
			return
		}

		let newMonth = actualMonth.value + (props.viewCount || 1)
		let newYear = actualYear.value
		while (newMonth > 12) {
			newMonth -= 12
			newYear++
		}
		actualMonth.value = newMonth
		actualYear.value = newYear
	}

	function getMonthName(monthIndex: number) {
		if ((props.viewCount || 1) <= 12) return months[showingMonth(monthIndex) - 1]
		else
			return (
				months[showingMonth(monthIndex) - 1] +
				"'" +
				showingYear(monthIndex).toString().slice(-2)
			)
	}

	return {
		monthSelectedDay,
		actualYear,
		actualMonth,
		activeDate,
		goToPrev,
		goToNext,
		getMonthName,
		showingMonth,
		showingYear,
		getExpandedDefinedDays,
		getExpandedMarkedDays,
		dayClicked
	}
}
