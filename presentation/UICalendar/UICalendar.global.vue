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
	import { watch, ref, computed } from 'vue'
	import type { IMarkedDay, IDefinedDay } from './types'
	import { expandAllRecurringDaysForRange } from './recurringUtils'

	const emit = defineEmits(['update:selectedDay', 'dayClicked'])
	const monthSelectedDay = ref<Date | String>('')
	const props = defineProps({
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
			type: [Date, String],
			required: false,
		},
		selectedDay: {
			type: [Date, String],
			default: null,
		},
	})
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
		() => monthSelectedDay,
		(newValue) => {
			console.log('selected day')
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
		monthSelectedDay.value = props.selectedDay
	})
	function onDaySelected(date: Date) {}

	const months = [
		'January',
		'February',
		'March',
		'April',
		'May',
		'June',
		'July',
		'August',
		'September',
		'October',
		'November',
		'December',
	]
	function dayClicked(date: Date) {
		emit('dayClicked', date, getDayMark(date))
	}

	// Handle previous month click
	function goToPrev() {
		actualMonth.value -= props.viewCount
		if (actualMonth.value <= 1) {
			actualMonth.value = actualMonth.value + 12
			actualYear.value--
		}
	}

	// Handle next month click
	function goToNext() {
		actualMonth.value += props.viewCount
		if (actualMonth.value >= 12) {
			actualMonth.value = actualMonth.value - 12
			actualYear.value++
		}
	}
	function getMonthName(monthIndex: number) {
		if (props.viewCount <= 12) return months[showingMonth(monthIndex) - 1]
		else
			return (
				months[showingMonth(monthIndex) - 1] +
				"'" +
				showingYear(monthIndex).toString().slice(-2)
			)
	}
	function showingMonth(monthIndex: number) {
		let month =
			actualMonth.value + monthIndex - Math.round(props.viewCount / 2)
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
			actualMonth.value + monthIndex - Math.round(props.viewCount / 2)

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
		return expandAllRecurringDaysForRange(start, end, props.definedDays)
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
		return expandAllRecurringDaysForRange(start, end, props.markedDays)
	}
	// Get marks of the day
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
</script>
<style lang="scss">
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
			gap: $grid-gap;
			max-width: 790px;
			width: fit-content;
			.month {
				//flex: 0 0 calc(33.333% - (2 * $grid-gap) / 3);
				max-width: 250px;
				min-width: 250px;
				//max-width: calc(33% - $grid-gap);

				.month-name {
					text-align: center;
				}
			}
		}
	}
</style>
