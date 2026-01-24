<template lang="pug">
.UICalendar
	.month-view(v-if="view=='month'")
		.view-header
			.prev(@click="goToPrev")
				UIIcon(iconname="chevron" width=10 height=10 rotate="180")
			.year(v-if="viewCount<=12") {{actualYear}}
			.next(@click="goToNext")
				UIIcon(iconname="chevron" width=10 height=10)
		.months
			.month(v-for="i in viewCount" :key="i")
				.month-name {{getMonthName(i)}}
				UICalendarMonth(
					:month="showingMonth(i)"
					:year="showingYear(i)"
					:definedDays="getExpandedDefinedDays(i)"
					:markedDays="getExpandedMarkedDays(i)"
					:selectedDay="monthSelectedDay"
					@dayClicked="dayClicked"
				)
</template>

<script lang="ts" setup>
import type { IMarkedDay, IDefinedDay } from '../../../../components/presentation/UICalendar/types'

const props = defineProps<{
	view: string
	viewCount: number
	actualYear: any
	monthSelectedDay: any
	goToPrev: () => void
	goToNext: () => void
	getMonthName: (i: number) => string
	showingMonth: (i: number) => number
	showingYear: (i: number) => number
	getExpandedDefinedDays: (i: number) => IDefinedDay[]
	getExpandedMarkedDays: (i: number) => IMarkedDay[]
	dayClicked: (date: Date) => void
}>()
</script>

<style lang="scss" scoped>
.UICalendar {
	width: fit-content;
	.view-header {
		display: flex;
		flex-direction: row;
		flex-wrap: nowrap;
		justify-content: space-between;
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
			&:hover {
				background-color: rgba(0, 0, 0, 0.05);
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
			//flex: 0 0 calc(33.333% - (2 * var(--grid-gap)) / 3);
			max-width: 250px;
			min-width: 250px;
			//max-width: calc(33% - var(--grid-gap));

			.month-name {
				text-align: center;
			}
		}
	}
}
</style>
