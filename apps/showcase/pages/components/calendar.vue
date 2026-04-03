<template lang="pug">
h1 Calendar
p.api-description Use the KCalendar component to display dates, view events, and allow users to select specific days.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column")
					KGrid(align="center")
						KPanel
							template(#header) Calendar with Marked Days
							KCalendar(view="month" :viewCount="1" day="2025-06-13" selectedDay="2025-06-13" :definedDays="_definedDays" :markedDays="_markedDays" @dayClicked="dayClicked")
			template(#code)
				CodeBlock
					pre.
						// 1. Define custom styled recurring days (e.g. Weekends)
						const definedDays: IDefinedDay[] = [
						  {
						    date: {
						      startDate: '2025-01-01',
						      endDate: '2025-12-31',
						      recurringRules: [{ unit: 'month', daysOfWeek: ['Sat', 'Sun'], unitOccuranceStartIndex: 0 }]
						    },
						    dayStyle: { isOffday: true, isUnderlined: true, isDisabled: true }
						  }
						]

						// 2. Highlight specific events or dates
						const markedDays = ref&lt;IMarkedDay[]&gt;([
						  {
						    date: { recurringRules: [{ unit: 'year', daysOfYear: [{ month: 1, day: 30 }] }] },
						    type: 'error',
						    label: 'My Birthday',
						    description: 'This is my birthday'
						  }
						])

						// 3. Use Component
						KCalendar(
						  view="month"
						  day="2025-06-13"
						  selectedDay="2025-06-13"
						  :definedDays="definedDays"
						  :markedDays="markedDays"
						  @dayClicked="dayClicked"
						)

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the KCalendar component using these attributes.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td view
							td 'month' | 'week'
							td 'month'
							td The type of calendar view (Month grid or Weekly schedule)
						tr
							td viewCount
							td number
							td 1
							td Number of months/weeks shown simultaneously in the view
						tr
							td day
							td Date | string
							td -
							td The focal date determining which month/week is currently displayed
						tr
							td selectedDay
							td Date | string
							td -
							td The currently selected date (supports v-model:selectedDay)
						tr
							td definedDays
							td 
								NuxtLink(to="/components/interfaces/IDefinedDay") IDefinedDay[]
							td []
							td Array of rules to style or disable specific days (e.g. weekends)
						tr
							td markedDays
							td 
								NuxtLink(to="/components/interfaces/IMarkedDay") IMarkedDay[]
							td []
							td Array of specific events or highlights attached to dates
			KPanel
				template(#header) Events
				p.api-description Interactivity hooks for the KCalendar.
				table.api-table
					thead
						tr
							th Name
							th Payload
							th Description
					tbody
						tr
							td @dayClicked
							td (date: Date, marked: IMarkedDay[])
							td Fired when a user clicks a calendar day
						tr
							td @update:selectedDay
							td (date: Date | string)
							td Fired when a new date is selected, enabling v-model sync
</template>

<script lang="ts" setup>
	import { ref } from 'vue'

	import type {
		IMarkedDay,
		IDefinedDay,
		IRecurringDate,
	} from '@katlux/toolkit/components/KCalendar/types.ts'


	const recurringDateWeekend: IRecurringDate = {
		startDate: '2025-01-01',
		endDate: '2025-12-31',
		recurringRules: [
			{
				unit: 'month',
				daysOfWeek: ['Sat', 'Sun'], // weekend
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
