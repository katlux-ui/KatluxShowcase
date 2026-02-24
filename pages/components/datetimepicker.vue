<template lang="pug">
KGrid(direction="column")
	KPanel
		template(#header) Default (MM-DD-YYYY HH:mm)
		KDateTimePicker(:calendarDefinedDays="_definedDays")
	
	KPanel
		template(#header) 15 min intervals
		KDateTimePicker(:calendarDefinedDays="_definedDays" :timeStep="15")
	
	KPanel
		template(#header) 12-hour format
		KDateTimePicker(:calendarDefinedDays="_definedDays" format="MM-DD-YYYY hh:mm A" timeFormat="hh:mm A")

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
