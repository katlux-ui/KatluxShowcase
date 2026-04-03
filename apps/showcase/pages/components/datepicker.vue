<template lang="pug">
h1 DatePicker
p.api-description Use the KDatePicker component to allow users to navigate through a calendar and select a specific date.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) KDatePicker
					KDatePicker(:calendarDefinedDays="_definedDays" format="MM-DD-YYYY")
			template(#code)
				CodeBlock
					pre.
						KDatePicker(:calendarDefinedDays="definedDays" format="MM-DD-YYYY")
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KDatePicker component using these attributes.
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
									td 'MM-DD-YYYY'
									td The date format string (e.g. DD-MM-YYYY)
								tr
									td day
									td Date | string
									td undefined
									td The initial or selected date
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
	import { ref } from 'vue'
	import type {
		IDefinedDay,
		IRecurringDate,
	} from '@katlux/toolkit/components/KCalendar/types.ts'

	const _date = ref('')

	const recurringDateWeekend: IRecurringDate = {
		startDate: '2025-01-01',
		endDate: '2025-12-31',
		recurringRules: [
			{
				unit: 'month',
				daysOfWeek: ['Sat', 'Sun'],
				unitOccuranceStartIndex: 0,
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

<style lang="sass"></style>
