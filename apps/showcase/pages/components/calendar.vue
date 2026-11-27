<template lang="pug">
h1 Calendar
p.api-description Use the KCalendar component to display dates, view events, and allow users to select specific days.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		KGrid(direction="column" gap="lg")
			ShowcaseViewer(title="Calendar with Marked Days (Single Month)")
				template(#showcase)
					KCalendar(view="month" :viewCount="1" day="2025-06-13" selectedDay="2025-06-13" :definedDays="_definedDays" :markedDays="_markedDays" @dayClicked="dayClicked")
				template(#code)
					CodeBlock
						pre(v-pre).
							KCalendar(
							  view="month"
							  :viewCount="1"
							  day="2025-06-13"
							  selectedDay="2025-06-13"
							  :definedDays="definedDays"
							  :markedDays="markedDays"
							  @dayClicked="dayClicked"
							)

			ShowcaseViewer(title="Multiple Months View (3 Months)")
				template(#showcase)
					KCalendar(view="month" :viewCount="3" day="2025-06-13" selectedDay="2025-06-13" :definedDays="_definedDays" :markedDays="_markedDays" @dayClicked="dayClicked")
				template(#code)
					CodeBlock
						pre(v-pre).
							KCalendar(
							  view="month"
							  :viewCount="3"
							  day="2025-06-13"
							  selectedDay="2025-06-13"
							  @dayClicked="dayClicked"
							)

			ShowcaseViewer(title="Week View (24-Hour Schedule with Events)")
				template(#showcase)
					KCalendar(view="week" :markedDays="_markedDays" @dayClicked="dayClicked")
				template(#code)
					CodeBlock
						pre(v-pre).
							KCalendar(
							  view="week"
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
							td v-model / modelValue
							td Date | string
							td -
							td The currently selected date (supports standard v-model two-way binding)
						tr
							td selectedDay / v-model:selectedDay
							td Date | string
							td -
							td The currently selected date (supports v-model:selectedDay for backwards compatibility)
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
						tr
							td min
							td Date | string | null
							td null
							td Minimum selectable date (inclusive); earlier days are disabled
						tr
							td max
							td Date | string | null
							td null
							td Maximum selectable date (inclusive); later days are disabled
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
							td @update:modelValue
							td (date: Date | string)
							td Fired when a new date is selected, enabling standard v-model sync
						tr
							td @update:selectedDay
							td (date: Date | string)
							td Fired when a new date is selected, enabling v-model:selectedDay sync
</template>

<script lang="ts" setup>
	import { ref } from 'vue'
	import { CAPIFlatServerDataProvider, ECacheStrategy } from '@katlux/providers'
	import type {
		IMarkedDay,
		IDefinedDay,
		IRecurringDate,
	} from '#toolkit/components/KCalendar/types'

	// DataProvider instance for Calendar events
	const calendarDataProvider = new CAPIFlatServerDataProvider({
		SSR: true,
		pageSize: 20,
		cacheStrategy: ECacheStrategy.IndexedDB,
		cacheLifetime: 60 * 60 * 1000,
	})
	calendarDataProvider.setAPIUrl('/api/exampleDataList')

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
	const today = new Date()
	const formatIsoSlot = (dayOffset: number, hour: number) => {
		const d = new Date(today)
		d.setDate(d.getDate() + dayOffset)
		d.setHours(hour, 0, 0, 0)
		return d
	}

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
		{
			date: formatIsoSlot(0, 9) as any,
			type: 'primary',
			label: 'Team Sync',
			description: 'Weekly sprint planning',
		},
		{
			date: formatIsoSlot(1, 14) as any,
			type: 'success',
			label: 'Client Demo',
			description: 'Present Katlux Showcase',
		},
		{
			date: formatIsoSlot(2, 11) as any,
			type: 'warning',
			label: 'Code Review',
			description: 'PR Walkthrough',
		},
	])
	const dayClicked = (date: Date, markedDays: IMarkedDay[]) => {
		console.log(date, markedDays)
	}
	void calendarDataProvider
</script>

<style lang="scss"></style>
