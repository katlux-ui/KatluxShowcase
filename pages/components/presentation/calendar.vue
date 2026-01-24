<template lang="pug">
	UIPanel
		template(#header)
			h3 Calendar with Marked Days
		UICalendar(view="month" :viewCount="12" day="2025-06-13" selectedDay="2025-06-13" :definedDays="_definedDays" :markedDays="_markedDays" @dayClicked="dayClicked")

</template>

<script lang="ts" setup>
	import { ref } from 'vue'

	import type {
		IMarkedDay,
		IDefinedDay,
		IRecurringDate,
	} from '~/components/NUIToolkit/components/presentation/UICalendar/types'

	const recurringDateWeekend: IRecurringDate = {
		startDate: '2025-01-01',
		endDate: '2025-12-31',
		recurringRules: [
			{
				unit: 'month',
				daysOfWeek: ['Sat', 'Sun'], // weekend
				//unitOccurrenceLimit: 1, // once in every month
				unitOccuranceStartIndex: 0, // from first
			},
		],
	}

	const lastWorkingDayOfMonth: IRecurringDate = {
		startDate: '2025-01-01',
		endDate: '2025-12-31',
		recurringRules: [
			{
				unit: 'month',
				unitOccurrenceLimit: 2, // occur two times
				unitOccuranceStartIndex: 0, // from first
				reverse: true,
				daysOfWeek: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
			},
		],
	}

	const _definedDays: IDefinedDay[] = [
		{
			date: recurringDateWeekend,
			dayStyle: { isOffday: true, isUnderlined: true, isDisabled: true },
		},
	]
	const _markedDays = ref<IMarkedDay[]>([
		{
			date: lastWorkingDayOfMonth,
			//date: '2025-05-05',
			type: 'warning',
			label: 'Last Working Day',
			description: 'This is the last working day of the month',
		},
		{
			date: {
				recurringRules: [
					{
						unit: 'year',
						daysOfYear: [{ month: 1, day: 30 }],
					},
				],
			},
			type: 'error',
			label: 'My Birthday',
			description: 'This is my birthday',
		},
	])
	const dayClicked = (date: Date, markedDays: IMarkedDay[]) => {
		console.log(date, markedDays)
	}
</script>

<style lang="scss"></style>
