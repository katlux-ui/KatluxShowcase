<template lang="pug">
h1 DateTimePicker
p.api-description Use the KDateTimePicker component to allow users to select a specific date and time from a calendar dropdown.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="row" :noGap="false" align="start")
					KPanel
						template(#header) Default (MM-DD-YYYY HH:mm)
						KDateTimePicker(:calendarDefinedDays="_definedDays")

					KPanel
						template(#header) 15 min intervals
						KDateTimePicker(:calendarDefinedDays="_definedDays" :timeStep="15")

					KPanel
						template(#header) 12-hour format
						KDateTimePicker(:calendarDefinedDays="_definedDays" format="MM-DD-YYYY hh:mm A" timeFormat="hh:mm A")
			template(#code)
				CodeBlock
					pre.
						// Default usage
						KDateTimePicker

						// 15 minute intervals
						KDateTimePicker(:timeStep="15")

						// 12-hour format
						KDateTimePicker(format="MM-DD-YYYY hh:mm A" timeFormat="hh:mm A")
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KDateTimePicker component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td format
									td string
									td 'MM-DD-YYYY HH:mm'
									td The full datetime format string to display
								tr
									td timeFormat
									td string
									td 'HH:mm'
									td The format string for the time portion
								tr
									td day
									td Date | string
									td undefined
									td The initial or selected date
								tr
									td timeStep
									td number
									td 30
									td The minute interval step in the time selection list
								tr
									td calendarDefinedDays
									td 
										NuxtLink(to="/components/interfaces/IDefinedDay") IDefinedDay[]
									td []
									td Array of defined days with custom styles or behaviors (like weekends)
								tr
									td calendarMarkedDays
									td 
										NuxtLink(to="/components/interfaces/IMarkedDay") IMarkedDay[]
									td []
									td Array of marked days to indicate specific events
</template>

<script lang="ts" setup>
import type {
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

const _definedDays: IDefinedDay[] = [
	{
		date: recurringDateWeekend,
		dayStyle: { isOffday: true, isUnderlined: true, isDisabled: true },
	},
]
</script>

<style lang="scss" scoped>
</style>
