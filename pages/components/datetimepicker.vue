<template lang="pug">
UIGrid(direction="column")
	UIPanel
		template(#header) Default (MM-DD-YYYY HH:mm)
		UIDateTimePicker(:calendarDefinedDays="_definedDays")
	
	UIPanel
		template(#header) 15 min intervals
		UIDateTimePicker(:calendarDefinedDays="_definedDays" :timeStep="15")
	
	UIPanel
		template(#header) 12-hour format
		UIDateTimePicker(:calendarDefinedDays="_definedDays" format="MM-DD-YYYY hh:mm A" timeFormat="hh:mm A")

</template>

<script lang="ts" setup>
import type {
	IDefinedDay,
	IRecurringDate,
} from '@nui/toolkit/components/UICalendar/types.ts'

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
