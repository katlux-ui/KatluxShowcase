import { computed, type PropType } from 'vue'
import type { IMarkedDay, IDefinedDay } from './types'

export interface KCalendarMonthProps {
	month: number
	year: number
	showingDate?: Date
	startingWeekday?: string
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	selectedDay?: Date | string
}

export interface KCalendarMonthEmits {
	(e: 'update:selectedDay', value: Date | string): void
	(e: 'dayClicked', value: Date | string): void
}

export const KCalendarMonthDefaultProps = {
	month: {
		type: Number,
		required: true,
	},
	year: {
		type: Number,
		required: true,
	},
	showingDate: {
		type: Date,
		required: false,
	},
	startingWeekday: {
		type: String,
		default: 'mon',
		validator: (value: string) =>
			['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].includes(
				value.toLowerCase()
			),
	},
	definedDays: {
		type: Array as PropType<IDefinedDay[]>,
		default: () => [],
	},
	markedDays: {
		type: Array as PropType<IMarkedDay[]>,
		default: () => [],
	},
	selectedDay: {
		type: [Date, String] as PropType<Date | string>,
		default: null,
	},
}

export function useKCalendarMonthLogic(props: KCalendarMonthProps, emit: KCalendarMonthEmits) {
	const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
	const weekdays = computed(() => {
		const startIndex = days.findIndex(
			(d) => d.toLowerCase() === (props.startingWeekday || 'mon').toLowerCase()
		)
		return [...days.slice(startIndex), ...days.slice(0, startIndex)]
	})

	const calendarDays = computed(() => {
		const daysInMonth = new Date(props.year, props.month, 0).getDate()
		const firstDayOfMonth = new Date(
			props.year,
			props.month - 1,
			1
		).getDay()

		const startIndex = [
			'sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat',
		].indexOf((props.startingWeekday || 'mon').toLowerCase())
		const adjustedFirstDay = (firstDayOfMonth - startIndex + 7) % 7

		const days: (number | string)[] = []

		for (let i = 0; i < adjustedFirstDay; i++) {
			days.push('')
		}

		for (let i = 1; i <= daysInMonth; i++) {
			days.push(i)
		}

		return days
	})

	function getCalendarDaysData(day: number): IMarkedDay[] {
		if (!day) return []
		const defined = (props.definedDays || []).filter((d) => {
			const raw = typeof d.date === 'string' ? new Date(d.date) : d.date
			return (
				raw instanceof Date &&
				raw.getDate() === day &&
				raw.getMonth() + 1 === props.month &&
				raw.getFullYear() === props.year
			)
		})
		const marked = (props.markedDays || []).filter((markedDay) => {
			const raw =
				typeof markedDay.date === 'string'
					? new Date(markedDay.date)
					: markedDay.date
			return (
				raw instanceof Date &&
				raw.getDate() === day &&
				raw.getMonth() + 1 === props.month &&
				raw.getFullYear() === props.year
			)
		})
		return [...defined, ...marked]
	}

	function isMarked(day: number | string): boolean {
		if (!day || typeof day === 'string') return false
		return (props.markedDays || []).some((markedDay) => {
			const date =
				typeof markedDay.date === 'string'
					? new Date(markedDay.date)
					: markedDay.date
			if (!(date instanceof Date)) return false
			return (
				date.getDate() === day &&
				date.getMonth() + 1 === props.month &&
				date.getFullYear() === props.year
			)
		})
	}

	function isSelectedDay(day: number): boolean {
		if (!props.selectedDay || !day) return false
		const selected =
			typeof props.selectedDay === 'string'
				? new Date(props.selectedDay)
				: props.selectedDay
		return (
			selected.getDate() === day &&
			selected.getMonth() + 1 === props.month &&
			selected.getFullYear() === props.year
		)
	}

	function getMarkedDayClass(day: number): string {
		const markedDays = getCalendarDaysData(day)
		if (!markedDays.length) return ''
		const classes: string[] = []
		markedDays.forEach((md) => {
			if (md.dayStyle?.isOffday) classes.push('offday')
			if (md.dayStyle?.isBold) classes.push('bold')
			if (md.dayStyle?.isUnderlined) classes.push('underlined')
			if (md.dayStyle?.isDisabled) classes.push('disabled')
			if (md.dayStyle?.isCircled) classes.push('circled')
			if (md.type) classes.push(md.type)
		})

		return classes.join(' ')
	}

	function selectDay(day: number | string) {
		if (!day) return
		const dayNum = typeof day === 'number' ? day : parseInt(day, 10)
		if (isNaN(dayNum) || dayNum <= 0) return

		const date = new Date(props.year, props.month - 1, dayNum)
		emit('update:selectedDay', date)
		emit('dayClicked', date)
	}

	return {
		weekdays,
		calendarDays,
		isMarked,
		isSelectedDay,
		getMarkedDayClass,
		selectDay,
		getCalendarDaysData
	}
}
