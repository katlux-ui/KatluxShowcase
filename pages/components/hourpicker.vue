<template lang="pug">
UIGrid(direction="column")
	UIPanel
		template(#header) Default Hour Picker
		p.description 30 minute steps, HH:mm format, full day range
		UIHourPicker(v-model="_time1" placeholder="Select time...")
		.selected-value
			strong Selected: 
			span {{ _time1 || 'None' }}
	
	UIPanel
		template(#header) 15 Minute Steps
		p.description Steps of 15 minutes
		UIHourPicker(v-model="_time2" :step="15" placeholder="Select time (15m step)")
		.selected-value
			strong Selected: 
			span {{ _time2 || 'None' }}

	UIPanel
		template(#header) 12-Hour Format (AM/PM)
		p.description Using 'hh:mm A' format
		UIHourPicker(v-model="_time3" format="hh:mm A" placeholder="Select time (12h format)")
		.selected-value
			strong Selected: 
			span {{ _time3 || 'None' }}

	UIPanel
		template(#header) Business Hours Only
		p.description 09:00 to 18:00
		UIHourPicker(v-model="_time4" startHour="09:00" endHour="18:00" :step="60" placeholder="Select business hour")
		.selected-value
			strong Selected: 
			span {{ _time4 || 'None' }}

	UIPanel
		template(#header) Disabled State
		UIHourPicker(v-model="_time5" disabled placeholder="Disabled picker")
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const _time1 = ref('')
const _time2 = ref('')
const _time3 = ref('')
const _time4 = ref('')
const _time5 = ref('12:00')
</script>

<style lang="scss" scoped>
.description {
	color: #666;
	font-size: 14px;
	margin-bottom: 8px;
}
.selected-value {
	margin-top: 12px;
	padding: 8px;
	background-color: var(--bg-light, #f8f9fa);
	border-radius: 4px;
}
</style>
