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
	.time-list {
		max-height: 200px;
		overflow-y: auto;
		border: 1px solid var(--border-color, #ccc);
		border-radius: 4px;
		
		.time-item {
			padding: 8px 12px;
			cursor: pointer;
			transition: background-color 0.2s;
			
			&:hover {
				background-color: var(--hover-bg, #f0f0f0);
			}
			
			&.selected {
				background-color: var(--primary-color, #007bff);
				color: var(--primary-text, white);
				font-weight: 500;
			}
			
			&:not(:last-child) {
				border-bottom: 1px solid var(--border-light, #e0e0e0);
			}
		}
	}
}
</style>
