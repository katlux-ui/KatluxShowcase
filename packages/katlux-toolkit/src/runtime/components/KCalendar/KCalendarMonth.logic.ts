import { computed, type PropType } from 'vue'
import type { IMarkedDay, IDefinedDay } from './types'

export interface KCalendarMonthProps {
	month: number
	year: number
	showingDate?: Date
	startingWeekday?: string
	definedDays?: IDefinedDay[]
	markedDays?: IMarkedDay[]
	selectedDay?: Date | string | (Date | string | null)[]
	range?: boolean
	hoverDate?: Date | null
}

export interface KCalendarMonthEmits {
	(e: 'update:selectedDay', value: Date | string | (Date | string | null)[]): void
	(e: 'dayClicked', value: Date | string): void
	(e: 'dayHover', value: Date | null): void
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
		type: [Date, String, Array] as PropType<Date | string | (Date | string | null)[]>,
		default: null,
	},
	range: {
		type: Boolean,
		default: false,
	},
	hoverDate: {
		type: [Date, Object] as PropType<Date | null>,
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

	function isSameDay(a: Date | string, b: Date | string): boolean {
		const da = a instanceof Date ? a : new Date(a)
		const db = b instanceof Date ? b : new Date(b)
		if (isNaN(da.getTime()) || isNaN(db.getTime())) return false
		return da.getFullYear() === db.getFullYear() &&
			da.getMonth() === db.getMonth() &&
			da.getDate() === db.getDate()
	}

	function isSelectedDay(day: number): boolean {
		if (!props.selectedDay || !day) return false
		if (Array.isArray(props.selectedDay)) {
			const [d1, d2] = props.selectedDay
			const cur = new Date(props.year, props.month - 1, day)
			const isD1 = d1 ? isSameDay(cur, d1) : false
			const isD2 = d2 ? isSameDay(cur, d2) : false
			return isD1 || isD2
		}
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

	function isRangeStart(day: number): boolean {
		if (!props.range || !props.selectedDay || !day) return false
		if (Array.isArray(props.selectedDay)) {
			const [d1, d2] = props.selectedDay
			if (!d1) return false
			const cur = new Date(props.year, props.month - 1, day)
			if (d1 && d2) {
				const start = new Date(d1).getTime() <= new Date(d2).getTime() ? d1 : d2
				return isSameDay(cur, start)
			}
			return isSameDay(cur, d1)
		}
		return false
	}

	function isRangeEnd(day: number): boolean {
		if (!props.range || !props.selectedDay || !day) return false
		if (Array.isArray(props.selectedDay)) {
			const [d1, d2] = props.selectedDay
			const cur = new Date(props.year, props.month - 1, day)
			if (d1 && d2) {
				const end = new Date(d1).getTime() <= new Date(d2).getTime() ? d2 : d1
				return isSameDay(cur, end)
			}
			if (d1 && !d2 && props.hoverDate) {
				if (new Date(props.hoverDate).getTime() >= new Date(d1).getTime()) {
					return isSameDay(cur, props.hoverDate)
				}
			}
		}
		return false
	}

	function isInRange(day: number): boolean {
		if (!props.range || !props.selectedDay || !day) return false
		if (Array.isArray(props.selectedDay)) {
			const [d1, d2] = props.selectedDay
			let start = d1 ? (d1 instanceof Date ? d1 : new Date(d1)) : null
			let end = d2 ? (d2 instanceof Date ? d2 : new Date(d2)) : null
			if (start && !end && props.hoverDate) {
				end = props.hoverDate instanceof Date ? props.hoverDate : new Date(props.hoverDate)
			}
			if (!start || !end) return false
			let minTime = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()
			let maxTime = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()
			if (minTime > maxTime) {
				const tmp = minTime
				minTime = maxTime
				maxTime = tmp
			}
			const curTime = new Date(props.year, props.month - 1, day).getTime()
			return curTime > minTime && curTime < maxTime
		}
		return false
	}

	function onDayHover(day: number | string) {
		if (!props.range) return
		if (!day) {
			emit('dayHover', null)
			return
		}
		const dayNum = typeof day === 'number' ? day : parseInt(day, 10)
		if (isNaN(dayNum) || dayNum <= 0) {
			emit('dayHover', null)
			return
		}
		const date = new Date(props.year, props.month - 1, dayNum)
		emit('dayHover', date)
	}

	function onDayKeyDown(e: KeyboardEvent, day: number) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault()
			selectDay(day)
			return
		}
		let targetDay: number | null = null
		if (e.key === 'ArrowLeft') targetDay = day - 1
		else if (e.key === 'ArrowRight') targetDay = day + 1
		else if (e.key === 'ArrowUp') targetDay = day - 7
		else if (e.key === 'ArrowDown') targetDay = day + 7

		if (targetDay !== null) {
			e.preventDefault()
			const daysInMonth = new Date(props.year, props.month, 0).getDate()
			if (targetDay >= 1 && targetDay <= daysInMonth) {
				const container = (e.currentTarget as HTMLElement)?.parentElement
				const el = container?.querySelector<HTMLElement>(`[data-day="${targetDay}"]`)
				el?.focus()
			}
		}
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
		isRangeStart,
		isRangeEnd,
		isInRange,
		onDayHover,
		onDayKeyDown,
		getMarkedDayClass,
		selectDay,
		getCalendarDaysData
	}
}
