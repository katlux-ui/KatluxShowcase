<template lang="pug">
	UIPanel
		h3 Calendar with Marked Days
		UICalendar(view="month" :viewCount="12" day="2025-06-12" selectedDay="2025-06-12" :markedDays="markedDays" )
		
		h4 Example Marked Days:
		ul
			li(v-for="day in markedDays" :key="day.date") 
				strong {{new Date(day.date).toLocaleDateString()}}: 
				| {{day.label}} ({{day.type}})
</template>

<script lang="ts" setup>
	import { ref } from 'vue'

	import type { MarkedDay } from '~/components/UIToolkit/presentation/UICalendar/types'

	const markedDays = ref<MarkedDay[]>([
		{
			date: '2025-05-03',
			type: 'default',
			label: 'Saturday Off',
			dayStyle: { isOffday: true },
			description: 'Weekend offday',
		},
		{
			date: '2025-05-06',
			type: 'success',
			label: 'Bold Day',
			dayStyle: { isBold: true },
			description: 'A special bolded day',
		},
		{
			date: '2025-05-04',
			type: 'default',
			label: 'Sunday Off',
			dayStyle: { isOffday: true },
			description: 'Weekend offday',
		},
		{
			date: '2025-05-05',
			type: 'default',
			label: 'First Monday Disabled',
			dayStyle: { isDisabled: true },
			description: 'First Monday of May is disabled',
		},
		{
			date: '2025-06-01',
			type: 'default',
			label: 'Sunday Off',
			dayStyle: { isOffday: true },
			description: 'Weekend offday',
		},
		{
			date: '2025-06-02',
			type: 'default',
			label: 'First Monday Disabled',
			dayStyle: { isDisabled: true },
			description: 'First Monday of June is disabled',
		},
		{
			date: '2025-06-07',
			type: 'default',
			label: 'Saturday Off',
			dayStyle: { isOffday: true },
			description: 'Weekend offday',
		},
		{
			date: '2025-06-08',
			type: 'default',
			label: 'Sunday Off',
			dayStyle: { isOffday: true },
			description: 'Weekend offday',
		},
		{
			date: '2025-06-11',
			type: 'primary',
			label: 'Circle Day',
			dayStyle: { isCircled: true },
			description: 'Special circled day in June',
		},
		{
			date: '2025-07-05',
			type: 'default',
			label: 'Saturday Off',
			dayStyle: { isOffday: true },
			description: 'Weekend offday',
		},
		{
			date: '2025-07-06',
			type: 'default',
			label: 'Sunday Off',
			dayStyle: { isOffday: true },
			description: 'Weekend offday',
		},
		{
			date: '2025-07-07',
			type: 'default',
			label: 'First Monday Disabled',
			dayStyle: { isDisabled: true },
			description: 'First Monday of July is disabled',
		},
		{
			date: '2025-07-04',
			type: 'success',
			label: 'Independence Day',
			dayStyle: { isUnderlined: true },
			description: '4th of July, underlined for emphasis',
		},
		{
			date: '2025-05-03',
			type: 'primary',
			label: 'Sprint Planning',
			description: 'Plan tasks for the next sprint',
		},
		{
			date: '2025-05-10',
			type: 'success',
			label: 'Release v1.5',
			description: 'Deploy new version to production',
		},
		{
			date: '2025-05-10',
			type: 'warning',
			label: 'Docs Review',
			description: 'Review documentation updates',
		},
		{
			date: '2025-05-15',
			type: 'error',
			label: 'Incident',
			description: 'Unexpected downtime reported',
		},
		{
			date: '2025-05-15',
			type: 'secondary',
			label: 'Team Lunch',
			description: 'Lunch with the whole team',
		},
		{
			date: '2025-05-20',
			type: 'dark',
			label: 'Security Audit',
			description: 'Quarterly security review',
		},
		{
			date: '2025-05-20',
			type: 'primary',
			label: 'Design Review',
			description: 'UI/UX feedback session',
		},
		{
			date: '2025-06-05',
			type: 'primary',
			label: 'Team Meeting',
			description: 'Weekly team sync and project updates',
		},
		{
			date: '2025-06-10',
			type: 'success',
			label: 'Project Completed',
			description: 'Q2 milestone achieved ahead of schedule',
		},
		{
			date: '2025-06-15',
			type: 'warning',
			label: 'Project Deadline',
			description: 'Final review and client presentation due',
		},
		{
			date: '2025-06-20',
			type: 'error',
			label: 'Critical Issue',
			description: 'Server maintenance and security patch required',
		},
		{
			date: '2025-06-25',
			type: 'secondary',
			label: 'Client Presentation',
			description: 'Demo new features to stakeholders',
		},
		{
			date: '2025-06-30',
			type: 'dark',
			label: 'System Maintenance',
			description: 'Monthly backup and performance optimization',
		},
		{
			date: '2025-07-04',
			type: 'primary',
			label: 'Independence Day',
			description: 'National holiday and team celebration',
		},
		{
			date: '2025-07-08',
			type: 'success',
			label: 'New Feature Launch',
			description: 'Release version 2.0 to production',
		},
		{
			date: '2025-07-12',
			type: 'warning',
			label: 'Code Review Deadline',
			description: 'Submit pull requests for Q3 features',
		},
		{
			date: '2025-07-18',
			type: 'error',
			label: 'Database Migration',
			description: 'Critical system upgrade and data transfer',
		},
		{
			date: '2025-07-22',
			type: 'secondary',
			label: 'Team Building',
			description: 'Outdoor activities and team bonding',
		},
		{
			date: '2025-07-28',
			type: 'dark',
			label: 'Quarterly Planning',
			description: 'Q3 roadmap and resource allocation',
		},
	])

	// Expose markedDays to template
	defineExpose({ markedDays })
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
