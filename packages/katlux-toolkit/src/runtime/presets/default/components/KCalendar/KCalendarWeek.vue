<template lang="pug">
.KCalendarWeek
	// Left fixed time column
	.time-column-wrapper
		.time-header-space
		.time-slots-container(ref="timeContainerRef")
			.time-slot(v-for="hour in 24" :key="hour")
				span {{ formatHour(hour - 1) }}

	// Right days schedule column
	.days-scroll-body(@scroll="handleScroll")
		.week-headers
			.day-header(v-for="(dayName, i) in weekDays" :key="i")
				.day-name {{ dayName }}
				.day-date(
					:class="{ today: isToday(weekDates[i]), selected: isSelected(weekDates[i]), disabled: isDayDisabled(weekDates[i]) }"
					:aria-disabled="isDayDisabled(weekDates[i]) ? 'true' : undefined"
					@click="!isDayDisabled(weekDates[i]) ? dayClicked(weekDates[i]) : null"
				) {{ weekDates[i].getDate() }}

		.days-grid
			.day-column(v-for="(date, dayIdx) in weekDates" :key="dayIdx")
				.hour-cell(
					v-for="hour in 24"
					:key="hour"
					:class="{ disabled: isDayDisabled(date) }"
					:aria-disabled="isDayDisabled(date) ? 'true' : undefined"
					@click="cellClicked(date, hour - 1)"
				)
					// Render events for this day & hour
					.event-tag(
						v-for="(evt, evtIdx) in getEventsForSlot(date, hour - 1)"
						:key="evtIdx"
						:class="evt.type || 'info'"
						:title="evt.description || evt.label"
					) {{ evt.label }}
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { DAY_NAMES } from '#toolkit/components/KCalendar/recurringUtils'
import type { IMarkedDay, TDAY_NAME } from '@katlux/toolkit/types'
import { parseDateValue } from '#toolkit/components/KDatePicker/KDatePicker.logic'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const timeContainerRef = ref<HTMLElement | null>(null)

function handleScroll(e: Event) {
	const target = e.target as HTMLElement
	if (timeContainerRef.value && target) {
		timeContainerRef.value.scrollTop = target.scrollTop
	}
}

const props = defineProps<{
	currentDate?: Date | string
	selectedDay?: Date | string | (Date | string | null)[]
	markedDays?: IMarkedDay[]
	min?: Date | string | null
	max?: Date | string | null
	dayClicked: (date: Date) => void
}>()

const { t } = useKatluxI18n()
const weekDays = computed(() => [...DAY_NAMES.slice(1), DAY_NAMES[0]].map((d) => t(d)))

const baseDate = computed(() => {
	return parseDateValue(props.currentDate) || new Date()
})

const weekDates = computed(() => {
	const curr = new Date(baseDate.value)
	const dayOfWeek = curr.getDay()
	const distanceToMon = (dayOfWeek + 6) % 7
	const monday = new Date(curr)
	monday.setDate(curr.getDate() - distanceToMon)

	const dates: Date[] = []
	for (let i = 0; i < 7; i++) {
		const d = new Date(monday)
		d.setDate(monday.getDate() + i)
		dates.push(d)
	}
	return dates
})

function formatHour(h: number) {
	return `${h.toString().padStart(2, '0')}:00`
}

function isToday(date: Date) {
	const today = new Date()
	return (
		date.getDate() === today.getDate() &&
		date.getMonth() === today.getMonth() &&
		date.getFullYear() === today.getFullYear()
	)
}

function isSelected(date: Date) {
	if (!props.selectedDay) return false
	const targetDay = Array.isArray(props.selectedDay) ? props.selectedDay[0] : props.selectedDay
	const sel = parseDateValue(targetDay)
	if (!sel) return false
	return (
		date.getDate() === sel.getDate() &&
		date.getMonth() === sel.getMonth() &&
		date.getFullYear() === sel.getFullYear()
	)
}

function isDayDisabled(date: Date): boolean {
	const curTime = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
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

function cellClicked(date: Date, hour: number) {
	if (isDayDisabled(date)) return
	const slotDate = new Date(date)
	slotDate.setHours(hour, 0, 0, 0)
	props.dayClicked(slotDate)
}

function getEventsForSlot(date: Date, hour: number): IMarkedDay[] {
	if (!props.markedDays) return []
	return props.markedDays.filter(evt => {
		if (!evt.date) return false
		let evtDate: Date | null = null

		// 1. Direct JS Date or Date string / ISO
		if (evt.date instanceof Date) {
			evtDate = evt.date
		} else if (typeof evt.date === 'string') {
			evtDate = parseDateValue(evt.date)
		} else if (evt.date.startDate) {
			evtDate = parseDateValue(evt.date.startDate)
		} else if (evt.date.recurringRules) {
			// Recurring rule support: check if recurring rule lands on this date
			const rules = evt.date.recurringRules
			for (const r of rules) {
				if (r.daysOfYear) {
					for (const doy of r.daysOfYear) {
						if (doy.month === (date.getMonth() + 1) && doy.day === date.getDate()) {
							evtDate = date
							break
						}
					}
				} else if (r.daysOfWeek) {
					const dayNames: TDAY_NAME[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
					const dayName = dayNames[date.getDay()]
					if (dayName && r.daysOfWeek.includes(dayName)) {
						evtDate = date
						break
					}
				}
			}
		}

		if (!evtDate || isNaN(evtDate.getTime())) return false

		const sameDay =
			evtDate.getDate() === date.getDate() &&
			evtDate.getMonth() === date.getMonth() &&
			evtDate.getFullYear() === date.getFullYear()

		if (!sameDay) return false

		// Default to 9 AM slot if no specific hour was assigned to the event
		const evtHour = (evt as IMarkedDay & { hour?: number }).hour ?? (evtDate.getHours() !== 0 ? evtDate.getHours() : 9)
		return evtHour === hour
	})
}
</script>

<style lang="scss" scoped>
.KCalendarWeek {
	width: 540px;
	border: 1px solid var(--border-color-light, #e5e7eb);
	border-radius: var(--border-radius-md, 8px);
	background: var(--panel-bg-default, #ffffff);
	overflow: hidden;
	box-sizing: border-box;
	display: flex;
	flex-direction: row;

	.time-column-wrapper {
		width: 50px;
		flex-shrink: 0;
		border-right: 1px solid var(--border-color-light, #e5e7eb);
		background: var(--neutral-50, #f9fafb);

		.time-header-space {
			height: 52px;
			border-bottom: 1px solid var(--border-color-light, #e5e7eb);
			box-sizing: border-box;
		}

		.time-slots-container {
			height: 340px;
			overflow: hidden;

			.time-slot {
				height: 36px;
				display: flex;
				align-items: flex-start;
				justify-content: center;
				padding-top: 2px;
				font-size: 10px;
				color: var(--font-color-secondary, #6b7280);
				border-bottom: 1px solid var(--border-color-light, #e5e7eb);
				box-sizing: border-box;
			}
		}
	}

	.days-scroll-body {
		flex: 1;
		height: 392px;
		overflow-y: scroll;
		min-width: 0;

		&::-webkit-scrollbar {
			width: 6px;
		}
		&::-webkit-scrollbar-track {
			background: var(--neutral-50, #f9fafb);
		}
		&::-webkit-scrollbar-thumb {
			background: var(--neutral-300, #d1d5db);
			border-radius: 3px;
		}

		.week-headers {
			position: sticky;
			top: 0;
			z-index: 10;
			display: grid;
			grid-template-columns: repeat(7, 1fr);
			border-bottom: 1px solid var(--border-color-light, #e5e7eb);
			background: var(--neutral-50, #f9fafb);
			height: 52px;
			box-sizing: border-box;

			.day-header {
				text-align: center;
				padding: 6px 2px;
				border-right: 1px solid var(--border-color-light, #e5e7eb);
				box-sizing: border-box;
				&:last-child { border-right: none; }

				.day-name {
					font-size: 11px;
					color: var(--font-color-secondary, #6b7280);
					font-weight: 500;
				}

				.day-date {
					width: 24px;
					height: 24px;
					margin: 2px auto 0 auto;
					display: flex;
					align-items: center;
					justify-content: center;
					border-radius: 50%;
					cursor: pointer;
					font-size: 12px;
					font-weight: 600;

					&.today { border: 2px solid var(--primary-500, #3b82f6); }
					&.selected { background: var(--primary-500, #3b82f6); color: #fff; }
					&.disabled {
						color: var(--neutral-500);
						opacity: 0.5;
						cursor: not-allowed;
						pointer-events: none;
					}
				}
			}
		}

		.days-grid {
			display: grid;
			grid-template-columns: repeat(7, 1fr);

			.day-column {
				border-right: 1px solid var(--border-color-light, #e5e7eb);
				box-sizing: border-box;
				&:last-child { border-right: none; }

				.hour-cell {
					height: 36px;
					border-bottom: 1px solid var(--border-color-light, #f3f4f6);
					box-sizing: border-box;
					padding: 1px;
					cursor: pointer;
					position: relative;
					transition: background 0.15s ease;

					&:hover {
						background: var(--neutral-100, #f3f4f6);
					}
					&.disabled {
						opacity: 0.5;
						cursor: not-allowed;
						pointer-events: none;
					}

					.event-tag {
						font-size: 9px;
						line-height: 1.1;
						padding: 2px 3px;
						border-radius: 3px;
						white-space: nowrap;
						overflow: hidden;
						text-overflow: ellipsis;
						color: #fff;
						background: var(--primary-500, #3b82f6);
						position: absolute;
						inset: 1px;
						z-index: 2;
						display: flex;
						align-items: center;

						&.warning { background: var(--warning-color, #eab308); color: #000; }
						&.error { background: var(--error-color, #ef4444); }
						&.success { background: var(--success-color, #22c55e); }
					}
				}
			}
		}
	}
}
</style>
