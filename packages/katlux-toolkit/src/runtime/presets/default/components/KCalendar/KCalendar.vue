<template lang="pug">
.KCalendar
	.week-view(v-if="view=='week'")
		.view-header
			.prev(@click="goToPrev")
				KIcon(iconname="chevron" width=10 height=10 rotate="180")
			.year {{ getMonthName(1) }} {{ actualYear }}
			.next(@click="goToNext")
				KIcon(iconname="chevron" width=10 height=10)
		KCalendarWeek(
			:currentDate="activeDate"
			:selectedDay="monthSelectedDay"
			:markedDays="rawMarkedDays && rawMarkedDays.length > 0 ? rawMarkedDays : getExpandedMarkedDays(1)"
			:min="min"
			:max="max"
			:dayClicked="dayClicked"
		)
	.month-view(v-else)
		.view-header
			.prev(@click="goToPrev")
				KIcon(iconname="chevron" width=10 height=10 rotate="180")
			.year(v-if="viewCount<=12") {{actualYear}}
			.next(@click="goToNext")
				KIcon(iconname="chevron" width=10 height=10)
		.months
			.month(v-for="i in viewCount" :key="i")
				.month-name {{getMonthName(i)}}
				KCalendarMonth(
					:month="showingMonth(i)"
					:year="showingYear(i)"
					:definedDays="getExpandedDefinedDays(i)"
					:markedDays="getExpandedMarkedDays(i)"
					:selectedDay="monthSelectedDay"
					:range="range"
					:hoverDate="hoverDate"
					:min="min"
					:max="max"
					@dayHover="onDayHover ? onDayHover($event) : null"
					@dayClicked="dayClicked"
				)
</template>

<script lang="ts" setup>
import type { IMarkedDay, IDefinedDay } from '@katlux/toolkit/types'

defineProps<{
	view: string
	viewCount: number
	range?: boolean
	actualYear?: number
	actualMonth?: number
	activeDate: Date
	monthSelectedDay?: Date | string | (Date | string | null)[]
	rawMarkedDays?: IMarkedDay[]
	hoverDate?: Date | null
	onDayHover?: (date: Date | null) => void
	goToPrev: () => void
	goToNext: () => void
	getMonthName: (i: number) => string
	showingMonth: (i: number) => number
	showingYear: (i: number) => number
	getExpandedDefinedDays: (i: number) => IDefinedDay[]
	getExpandedMarkedDays: (i: number) => IMarkedDay[]
	dayClicked: (date: Date) => void
	min?: Date | string | null
	max?: Date | string | null
}>()
</script>

<style lang="scss" scoped>
.KCalendar {
	width: fit-content;
	color: var(--font-color-primary);
	.view-header {
		display: flex;
		flex-direction: row;
		flex-wrap: nowrap;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 8px;

		.year {
			color: var(--font-color-heading);
			font-weight: var(--font-weight-semibold);
		}

		.prev,
		.next {
			cursor: pointer;
			transition: all 0.2s ease;
			width: 28px;
			height: 28px;
			display: flex;
			justify-content: center;
			align-items: center;
			border-radius: 4px;
			color: var(--font-color-primary);

			&:hover {
				background-color: var(--border-color-light);
			}
		}
	}
	.months {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		gap: var(--grid-gap);
		max-width: 790px;
		width: fit-content;
		.month {
			max-width: 250px;
			min-width: 250px;

			.month-name {
				text-align: center;
				color: var(--font-color-heading);
				font-weight: var(--font-weight-semibold);
				margin-bottom: 4px;
			}
		}
	}
}
</style>
