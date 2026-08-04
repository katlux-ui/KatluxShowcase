<template lang="pug">
.KHourSelect
	label.k-input-label(v-if="label") {{ label }}
	.time-list
		.time-item(
			v-for="time in timeSlots" 
			:key="time"
			:class="{ selected: time === selectedTime }"
			@click="selectTime(time)"
		) {{ time }}
</template>

<script lang="ts" setup>
const props = defineProps<{
	label?: string
	timeSlots: string[]
	selectedTime: string
	selectTime: (time: string) => void
}>()
</script>

<style lang="scss" scoped>
.KHourSelect {
	color: var(--font-color-primary);
	.time-list {
		max-height: 200px;
		overflow-y: auto;
		border: 1px solid var(--border-color-light);
		border-radius: var(--border-radius-sm);
		background-color: var(--panel-bg-default);
		
		.time-item {
			padding: 8px 12px;
			cursor: pointer;
			transition: background-color 0.2s;
			color: var(--font-color-primary);
			
			&:hover {
				background-color: var(--border-color-light);
			}
			
			&.selected {
				background-color: var(--primary-500);
				color: #ffffff;
				font-weight: 500;
			}
			
			&:not(:last-child) {
				border-bottom: 1px solid var(--border-color-light);
			}
		}
	}
}
</style>
