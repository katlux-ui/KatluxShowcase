<template lang="pug">
.KCalendarMonth
	.calendar-header
		.weekday(v-for="weekday of weekdays" :key="weekday") {{weekday}}
	.calendar-days(@mouseleave="onDayHover ? onDayHover('') : null")
		.day(
			v-for="(day, index) of calendarDays" 
			:key="`${year}-${month}-${index}`"
			:ref="(el) => setDayRef(day, el)"
			:data-day="day || undefined"
			:tabindex="day && !(isDayDisabled && isDayDisabled(day)) ? 0 : -1"
			:role="day ? 'button' : undefined"
			:aria-label="day ? `${year}-${month}-${day}` : undefined"
			:aria-disabled="day && isDayDisabled && isDayDisabled(day) ? 'true' : undefined"
			:class="[{ marked: isMarked(day), empty: !day, disabled: Boolean(day) && isDayDisabled && isDayDisabled(day), selected: isSelectedDay(day), 'range-start': isRangeStart && isRangeStart(day), 'range-end': isRangeEnd && isRangeEnd(day), 'in-range': isInRange && isInRange(day) }, getMarkedDayClass(day)]"
			@click="day && !(isDayDisabled && isDayDisabled(day)) ? selectDay(day) : null"
			@keydown="day && onDayKeyDown ? onDayKeyDown($event, day) : null"
			@mouseenter="day && onDayHover ? onDayHover(day) : null"
		) 
			span.day-number(
				v-if="day"
			) {{day}}
			span.marked-indicators-row(v-if="getCalendarDaysData(day).length > 0")
				span.marked-indicator(
					v-for="md in getCalendarDaysData(day).slice(0, 3)"
					:key="md.type + '-' + md.label"
					:class="md.type"
					:title="md.label"
				)
</template>

<script lang="ts" setup>
import { watch } from 'vue'
import type { IMarkedDay } from '@katlux/toolkit/types'

const props = defineProps<{
	year: number
	month: number
	weekdays: string[]
	calendarDays: (number|string)[]
	focusedDay?: number | null
	focusRequestId?: number
	isMarked: (day: number | string) => boolean
	isSelectedDay: (day: number) => boolean
	isRangeStart?: (day: number) => boolean
	isRangeEnd?: (day: number) => boolean
	isInRange?: (day: number) => boolean
	onDayHover?: (day: number | string) => void
	onDayKeyDown?: (e: KeyboardEvent, day: number) => void
	getMarkedDayClass: (day: number) => string
	selectDay: (day: number) => void
	getCalendarDaysData: (day: number) => IMarkedDay[]
	isDayDisabled?: (day: number | string) => boolean
}>()

const dayRefs = new Map<number, { focus?: () => void }>()

const setDayRef = (day: number | string, el: unknown) => {
	if (typeof day !== 'number' || day <= 0) return
	if (el && typeof (el as { focus?: () => void }).focus === 'function') {
		dayRefs.set(day, el as { focus?: () => void })
	} else {
		dayRefs.delete(day)
	}
}

watch(
	() => [props.focusRequestId, props.focusedDay] as const,
	([reqId, day], [prevReqId]) => {
		if (reqId && reqId !== prevReqId && typeof day === 'number') {
			dayRefs.get(day)?.focus?.()
		}
	}
)
</script>

<style lang="scss" scoped>
@use 'sass:color';

.KCalendarMonth {
	width: 100%;
	.calendar-header {
		width: 100%;
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		align-items: center;

		.weekday {
			text-align: center;
			color: var(--font-color-secondary);
			font-size: var(--font-size-sm);
			font-weight: var(--font-weight-medium);
		}
	}
	.calendar-days {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		.day {
			text-align: center;
			position: relative;
			padding: 4px;
			border-radius: 4px;
			cursor: pointer;
			transition: all 0.2s ease;
			width: 28px;
			height: 28px;
			color: var(--font-color-primary);

			display: flex;
			flex-direction: row;
			align-items: center;
			justify-content: center;

			&:hover {
				background-color: var(--border-color-light);
			}

			&.marked {
				&:hover {
					opacity: 0.8;
				}
			}

			&.empty {
				cursor: default;

				&:hover {
					background-color: transparent;
				}
			}

			// Type-based styling
			&.success {
				color: var(--accent-700);
				background-color: var(--accent-100);

				&:hover {
					background-color: var(--accent-300);
				}
			}

			&.error {
				color: var(--error-color);
				background-color: var(--error-color-light);
			}

			&.warning {
				color: var(--warning-color);
				background-color: var(--warning-color-light);

				&:hover {
					background-color: var(--warning-color-light);
				}
			}

			&.primary {
				color: var(--primary-700);
				background-color: var(--primary-100);

				&:hover {
					background-color: var(--primary-300);
				}
			}

			&.secondary {
				color: var(--font-color-primary);
				background-color: var(--neutral-100);

				&:hover {
					background-color: var(--neutral-200);
				}
			}

			&.dark {
				color: var(--font-color-light);
				background-color: var(--neutral-700);

				&:hover {
					background-color: var(--neutral-500);
				}
			}

			&.offday {
				font-style: italic;
				color: var(--font-color-secondary);
			}
			&.bold {
				font-weight: bold;
			}
			&.underlined {
				text-decoration: underline;
			}
			&.disabled {
				color: var(--neutral-500);
				pointer-events: none;
				background: transparent;
				opacity: 0.5;
			}
			&.circled {
				.day-number {
					display: flex;
					align-items: center;
					justify-content: center;
					border: 2px solid var(--primary-500);
					border-radius: 50%;
					box-sizing: border-box;
					width: 24px;
					height: 24px;
				}
			}
			&.selected {
				background-color: var(--primary-500);
				color: #ffffff;
				.day-number {
					display: flex;
					align-items: center;
					justify-content: center;
					width: 24px;
					height: 24px;
				}
			}
			&.in-range {
				background-color: var(--calendar-range-bg, var(--primary-100));
				color: var(--calendar-range-color, var(--primary-700));
				border-radius: 0;

				&:hover {
					background-color: var(--calendar-range-hover-bg, var(--primary-300));
				}
			}
			&.range-start {
				border-top-right-radius: 0;
				border-bottom-right-radius: 0;
			}
			&.range-end {
				border-top-left-radius: 0;
				border-bottom-left-radius: 0;
			}
			&.range-start.range-end {
				border-radius: 4px;
			}
			.marked-indicators-row {
				position: absolute;
				top: 2px;
				right: 2px;
				display: flex;
				gap: 2px;
				z-index: 2;
				flex-direction: column;
				.marked-indicator {
					width: 6px;
					height: 6px;
					border-radius: 50%;
					opacity: 0.7;
					display: inline-block;

					&.primary {
						background-color: var(--primary-500);
					}
					&.success {
						background-color: var(--success-color);
					}
					&.warning {
						background-color: var(--warning-color);
					}
					&.error {
						background-color: var(--error-color);
					}
					&.secondary {
						background-color: var(--neutral-500);
					}
					&.dark {
						background-color: var(--neutral-100);
					}
				}
			}
		}
	}
}
</style>
