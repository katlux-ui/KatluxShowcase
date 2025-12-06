<template lang="pug">
	.UICalendarMonth
		.calendar-header
			.weekday(v-for="weekday of weekdays") {{weekday}}
		.calendar-days
			.day(
				v-for="(day, index) of calendarDays" 
				:key="`${props.year}-${props.month}-${index}`"
				:class="[{ marked: isMarked(day), empty: !day, selected: isSelectedDay(day) }, getMarkedDayClass(day)]"
				@click="selectDay(day)"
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
	import type { IMarkedDay, IDefinedDay, IRecurringDate } from './types'
	import {
		expandAllRecurringDaysForRange,
		expandRecurringForMonth,
		expandAllDefinedDaysForMonth,
		expandAllMarkedDaysForMonth,
	} from './recurringUtils'

	const props = defineProps({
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
			type: [Date, String],
			default: null,
		},
	})
	const emit = defineEmits<{
		(e: 'update:selectedDay', value: Date | String): void
		(e: 'dayClicked', value: Date | String): void
	}>()
	const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
	const weekdays = computed(() => {
		const startIndex = days.findIndex(
			(d) => d.toLowerCase() === props.startingWeekday.toLowerCase()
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

		// Adjust first day based on starting weekday
		const startIndex = [
			'sun',
			'mon',
			'tue',
			'wed',
			'thu',
			'fri',
			'sat',
		].indexOf(props.startingWeekday.toLowerCase())
		const adjustedFirstDay = (firstDayOfMonth - startIndex + 7) % 7

		// Create array with empty days for padding at the beginning
		const days = []

		// Add empty days for padding
		for (let i = 0; i < adjustedFirstDay; i++) {
			days.push('')
		}

		// Add actual days of the month
		for (let i = 1; i <= daysInMonth; i++) {
			days.push(i)
		}

		return days
	})

	function isDateObject(val: unknown): val is Date {
		return val instanceof Date && !isNaN(val.getTime())
	}
	function getCalendarDaysData(day: number): IMarkedDay[] {
		if (!day) return []
		const defined = props.definedDays.filter((d) => {
			const raw = typeof d.date === 'string' ? new Date(d.date) : d.date
			return (
				raw instanceof Date &&
				raw.getDate() === day &&
				raw.getMonth() + 1 === props.month &&
				raw.getFullYear() === props.year
			)
		})
		const marked = props.markedDays.filter((markedDay) => {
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

	// Check if a day is marked
	function isMarked(day: number | string): boolean {
		if (!day || typeof day === 'string') return false
		return props.markedDays.some((markedDay) => {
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

	// Add a function to get classes for a marked day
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
	function selectDay(day: number) {
		emit('update:selectedDay', new Date(props.year, props.month - 1, day))
		emit('dayClicked', new Date(props.year, props.month - 1, day))
	}
</script>
<style lang="scss">
	@use 'sass:color';

	.UICalendarMonth {
		width: 100%;
		.calendar-header {
			width: 100%;
			display: grid;
			grid-template-columns: repeat(7, 1fr);
			align-items: center;

			.weekday {
				text-align: center;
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

				display: flex;
				flex-direction: row;
				align-items: center;
				justify-content: center;

				&:hover {
					background-color: rgba(0, 0, 0, 0.05);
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
					color: $accent-700;
					background-color: $accent-100;

					&:hover {
						background-color: $accent-300;
					}
				}

				&.error {
					color: $error-color;
					background-color: color.adjust(
						$error-color,
						$lightness: 30%
					);

					&:hover {
						background-color: color.adjust(
							$error-color,
							$lightness: 30%
						);
					}
				}

				&.warning {
					color: $warning-color;
					background-color: color.adjust(
						$warning-color,
						$lightness: 40%
					);

					&:hover {
						background-color: color.adjust(
							$warning-color,
							$lightness: 30%
						);
					}
				}

				&.primary {
					color: $primary-700;
					background-color: $primary-100;

					&:hover {
						background-color: $primary-300;
					}
				}

				&.secondary {
					color: $font-color-primary;
					background-color: $neutral-100;

					&:hover {
						background-color: $neutral-200;
					}
				}

				&.dark {
					color: $font-color-light;
					background-color: $neutral-700;

					&:hover {
						background-color: $neutral-500;
					}
				}

				&.offday {
					font-style: italic;
					color: $neutral-500;
				}
				&.bold {
					font-weight: bold;
				}
				&.underlined {
					text-decoration: underline;
				}
				&.disabled {
					color: $neutral-400;
					pointer-events: none;
					background: $neutral-100;
					opacity: 0.6;
				}
				&.circled {
					.day-number {
						display: inline-block;
						border: 2px solid $primary-500;
						border-radius: 50%;
						box-sizing: border-box;
						background: $background-color-light;
					}
				}
				&.selected {
					background-color: $primary-100;
					color: $primary-700;
					.day-number {
						display: inline-block;
						border: 2px solid $primary-900;
						border-radius: 50%;
						box-sizing: border-box;
						background: $background-color-light;
						width: 23px;
					}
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
							background-color: $primary-500;
						}
						&.success {
							background-color: $success-color;
						}
						&.warning {
							background-color: $warning-color;
						}
						&.error {
							background-color: $error-color;
						}
						&.secondary {
							background-color: $neutral-500;
						}
						&.dark {
							background-color: $neutral-100;
						}
					}
				}
			}
		}
	}
</style>
