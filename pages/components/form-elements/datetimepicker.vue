<template lang="pug">
	UIPanel
		template(#header) UIDateTimePicker
		UIDateTimePicker(:calendarDefinedDays="_definedDays")

</template>

<script lang="ts" setup>
	import type {
		IDefinedDay,
		IRecurringDate,
	} from '~/components/NUIToolkit/components/presentation/UICalendar/types'
	const _date = ref('')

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

<style lang="sass"></style>
