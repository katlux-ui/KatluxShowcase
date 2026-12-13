import { computed, ref, type PropType } from 'vue'
import type { IMarkedDay, IDefinedDay, KCalendarMonthProps, KCalendarMonthEmits } from '@katlux/toolkit/types'
import { DAY_NAMES } from './recurringUtils'
import { parseDateValue } from '../KDatePicker/KDatePicker.logic'
import { useKatluxI18n } from '../../composables/useKatluxI18n'

export type { KCalendarMonthProps, KCalendarMonthEmits } from '@katlux/toolkit/types'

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
	min: {
		type: [Date, String] as PropType<Date | string | null>,
		default: null,
	},
	max: {
		type: [Date, String] as PropType<Date | string | null>,
		default: null,
	},
}

export function useKCalendarMonthLogic(props: KCalendarMonthProps, emit: KCalendarMonthEmits) {
	const { t } = useKatluxI18n()
	const weekdays = computed(() => {
		const startIndex = DAY_NAMES.findIndex(
			(d) => d.toLowerCase() === (props.startingWeekday || 'mon').toLowerCase()
		)
		const ordered = [...DAY_NAMES.slice(startIndex), ...DAY_NAMES.slice(0, startIndex)]
		return ordered.map((d) => t(d))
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
			const raw = parseDateValue(d.date)
			return (
				raw instanceof Date &&
				raw.getDate() === day &&
				raw.getMonth() + 1 === props.month &&
				raw.getFullYear() === props.year
			)
		})
		const marked = (props.markedDays || []).filter((markedDay) => {
			const raw = parseDateValue(markedDay.date)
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
			const date = parseDateValue(markedDay.date)
			if (!date) return false
			return (
				date.getDate() === day &&
				date.getMonth() + 1 === props.month &&
				date.getFullYear() === props.year
			)
		})
	}

	function isSameDay(a: Date | string, b: Date | string): boolean {
		const da = parseDateValue(a)
		const db = parseDateValue(b)
		if (!da || !db) return false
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
		const selected = parseDateValue(props.selectedDay)
		if (!selected) return false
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
			const pd1 = d1 ? parseDateValue(d1) : null
			if (!pd1) return false
			const cur = new Date(props.year, props.month - 1, day)
			if (d2) {
				const pd2 = parseDateValue(d2)
				if (pd2) {
					const start = pd1.getTime() <= pd2.getTime() ? pd1 : pd2
					return isSameDay(cur, start)
				}
			}
			return isSameDay(cur, pd1)
		}
		return false
	}

	function isRangeEnd(day: number): boolean {
		if (!props.range || !props.selectedDay || !day) return false
		if (Array.isArray(props.selectedDay)) {
			const [d1, d2] = props.selectedDay
			const pd1 = d1 ? parseDateValue(d1) : null
			if (!pd1) return false
			const cur = new Date(props.year, props.month - 1, day)
			if (d2) {
				const pd2 = parseDateValue(d2)
				if (pd2) {
					const end = pd1.getTime() <= pd2.getTime() ? pd2 : pd1
					return isSameDay(cur, end)
				}
			}
			if (!d2 && props.hoverDate) {
				const hover = parseDateValue(props.hoverDate)
				if (hover && hover.getTime() >= pd1.getTime()) {
					return isSameDay(cur, hover)
				}
			}
		}
		return false
	}

	function isInRange(day: number): boolean {
		if (!props.range || !props.selectedDay || !day) return false
		if (Array.isArray(props.selectedDay)) {
			const [d1, d2] = props.selectedDay
			const start = d1 ? parseDateValue(d1) : null
			let end = d2 ? parseDateValue(d2) : null
			if (start && !end && props.hoverDate) {
				end = parseDateValue(props.hoverDate)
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

	function isDayDisabled(day: number | string): boolean {
		if (!day) return false
		const dayNum = typeof day === 'number' ? day : parseInt(day, 10)
		if (isNaN(dayNum) || dayNum <= 0) return false

		const hasDisabledMark = getCalendarDaysData(dayNum).some((d) => Boolean(d.dayStyle?.isDisabled))
		if (hasDisabledMark) return true

		const curTime = new Date(props.year, props.month - 1, dayNum).getTime()
		if (props.min != null) {
			const minParsed = parseDateValue(props.min)
			if (minParsed) {
				const minTime = new Date(minParsed.getFullYear(), minParsed.getMonth(), minParsed.getDate()).getTime()
				if (curTime < minTime) return true
			}
		}
		if (props.max != null) {
			const maxParsed = parseDateValue(props.max)
			if (maxParsed) {
				const maxTime = new Date(maxParsed.getFullYear(), maxParsed.getMonth(), maxParsed.getDate()).getTime()
				if (curTime > maxTime) return true
			}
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
		if (isNaN(dayNum) || dayNum <= 0 || isDayDisabled(dayNum)) {
			emit('dayHover', null)
			return
		}
		const date = new Date(props.year, props.month - 1, dayNum)
		emit('dayHover', date)
	}

	const focusedDay = ref<number | null>(null)
	const focusRequestId = ref(0)

	function onDayKeyDown(e: KeyboardEvent, day: number) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault()
			if (!isDayDisabled(day)) {
				selectDay(day)
			}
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
				focusedDay.value = targetDay
				focusRequestId.value++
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
		if (isNaN(dayNum) || dayNum <= 0 || isDayDisabled(dayNum)) return

		const date = new Date(props.year, props.month - 1, dayNum)
		emit('update:selectedDay', date)
		emit('dayClicked', date)
	}

	return {
		weekdays,
		calendarDays,
		focusedDay,
		focusRequestId,
		isMarked,
		isSelectedDay,
		isRangeStart,
		isRangeEnd,
		isInRange,
		onDayHover,
		onDayKeyDown,
		getMarkedDayClass,
		selectDay,
		getCalendarDaysData,
		isDayDisabled
	}
}
