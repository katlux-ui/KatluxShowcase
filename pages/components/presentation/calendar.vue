<template lang="pug">
	UIPanel
		h3 Calendar with Marked Days
		UICalendar(view="month" :viewCount="12" day="2025-06-12" selectedDay="2025-06-12" :definedDays="_definedDays" :markedDays="_markedDays" )
		
		h4 Example Marked Days:
		ul
			li(v-for="day in markedDays" :key="day.date") 
				strong {{new Date(day.date).toLocaleDateString()}}: 
				| {{day.label}} ({{day.type}})
</template>

<script lang="ts" setup>
	import { ref } from 'vue'

	import type {
		MarkedDay,
		DefinedDay,
		RecurringDate,
	} from '~/components/UIToolkit/presentation/UICalendar/types'

	const recurringDateWeekend: RecurringDate = {
		//startDate: '2025-01-01',
		//endDate: '2025-12-31',
		recurringRules: [
			{
				unit: 'month',
				daysOfWeek: ['Sat', 'Sun'], // weekend
				//unitOccurrenceLimit: 1, // once in every month
				unitOccuranceStartIndex: 0, // from first
				//matchingDayStyle: { isUnderlined: true },
			},
		],
	}

	const lastWorkingDayOfMonth: RecurringDate = {
		//startDate: '2025-01-01',
		//endDate: '2025-12-31',
		recurringRules: [
			{
				unit: 'month',
				unitOccurrenceLimit: 2, // occur two times
				unitOccuranceStartIndex: 0, // from first
				reverse: true,
				daysOfWeek: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
				//matchingDayStyle: { isOffday: false },
			},
		],
	}

	const _definedDays: DefinedDay[] = [
		{
			date: recurringDateWeekend,
			dayStyle: { isOffday: true },
		},
	]
	const _markedDays = ref<MarkedDay[]>([
		{
			date: lastWorkingDayOfMonth,
			//date: '2025-05-05',
			type: 'primary',
			label: 'Last Working Day',
			description: 'This is the last working day of the month',
		},
		{
			date: {
				recurringRules: [
					{
						unit: 'year',
						daysOfYear: { month: 6, day: 14 },
					},
				],
			},
			type: 'error',
			label: 'My Birthday',
			description: 'This is my birthday',
		},
	])

	// Expose markedDays to template
	//defineExpose({ markedDays })
</script>

<style lang="scss">
	h3,
	h4 {
		margin-bottom: 1rem;
	}

	ul {
		list-style: none;
		padding: 0;

		li {
			padding: 0.5rem 0;
			border-bottom: 1px solid #eee;

			&:last-child {
				border-bottom: none;
			}
		}
	}
</style>
