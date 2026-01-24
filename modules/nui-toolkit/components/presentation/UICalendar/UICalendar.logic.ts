import { watch, ref, computed, onMounted } from 'vue'
import type { IMarkedDay, IDefinedDay } from './types'
import { expandAllRecurringDaysForRange } from './recurringUtils'

export interface UICalendarProps {
	view?: string
	viewCount?: number
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	day?: Date | String
	selectedDay?: Date | String
}

export interface UICalendarEmits {
	(e: 'update:selectedDay', value: Date | String): void
	(e: 'dayClicked', date: Date, marked: IMarkedDay[]): void
}

export const UICalendarDefaultProps = {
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
}

export function useUICalendarLogic(props: UICalendarProps, emit: UICalendarEmits) {
	const monthSelectedDay = ref<Date | String>('')
	const actualMonth = ref()
	const actualWeek = ref()
	const actualYear = ref()

	const currentView = computed(() => props.view ?? 'month')

	watch(
		() => props.day,
		(newVal) => {
			if (!newVal) return
			const date = typeof newVal === 'string' ? new Date(newVal) : newVal
			if (!isNaN(date.getTime())) {
				actualMonth.value = date.getMonth() + 1
				actualYear.value = date.getFullYear()
			}
		},
		{ immediate: true }
	)
	watch(
		() => monthSelectedDay.value,
		(newValue) => {
			if (newValue !== props.selectedDay)
				emit('update:selectedDay', newValue)
		}
	)
	watch(
		() => props.selectedDay,
		(newValue) => {
			monthSelectedDay.value = newValue
		}
	)
	onMounted(() => {
		monthSelectedDay.value = props.selectedDay || ''
	})

	const months = [
		'January', 'February', 'March', 'April', 'May', 'June',
		'July', 'August', 'September', 'October', 'November', 'December',
	]

	function showingMonth(monthIndex: number) {
		let month =
			actualMonth.value + monthIndex - Math.round((props.viewCount || 1) / 2)
		if (month > 12) {
			month = ((month - 1) % 12) + 1
		} else if (month < 1) {
			month = 12 + (month % 12)
		}
		return month
	}

	function showingYear(monthIndex: number) {
		let year = actualYear.value
		let month =
			actualMonth.value + monthIndex - Math.round((props.viewCount || 1) / 2)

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
		const markedDaysOfMonth = getExpandedMarkedDays(date.getMonth() + 1)
		const markedDays = markedDaysOfMonth.filter((markedDay) => {
			const _date =
				typeof markedDay.date === 'string'
					? new Date(markedDay.date)
					: markedDay.date
			if (!(date instanceof Date)) return false
			return _date.toString() == date.toString()
		})
		return markedDays
	}

	function dayClicked(date: Date) {
		emit('dayClicked', date, getDayMark(date))
	}

	function goToPrev() {
		actualMonth.value -= (props.viewCount || 1)
		if (actualMonth.value <= 1) {
			actualMonth.value = actualMonth.value + 12
			actualYear.value--
		}
	}

	function goToNext() {
		actualMonth.value += (props.viewCount || 1)
		if (actualMonth.value >= 12) {
			actualMonth.value = actualMonth.value - 12
			actualYear.value++
		}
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
