<template lang="pug">
.UICalendarMonth
	.calendar-header
		.weekday(v-for="weekday of weekdays") {{weekday}}
	.calendar-days
		.day(
			v-for="(day, index) of calendarDays" 
			:key="`${year}-${month}-${index}`"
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
import type { IMarkedDay } from '../../../presentation/UICalendar/types'

const props = defineProps<{
	year: number
	month: number
	weekdays: string[]
	calendarDays: (number|string)[]
	isMarked: (day: number | string) => boolean
	isSelectedDay: (day: number) => boolean
	getMarkedDayClass: (day: number) => string
	selectDay: (day: number) => void
	getCalendarDaysData: (day: number) => IMarkedDay[]
}>()
</script>

<style lang="scss" scoped>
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
