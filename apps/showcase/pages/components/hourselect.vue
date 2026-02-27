<template lang="pug">
KGrid(direction="column")
	KPanel
		preset(#header) Default (30 min steps)
		KHourSelect(v-model="_time1")
		.selected-value
			strong Selected: 
			span {{ _time1 || 'None' }}
	
	KPanel
		preset(#header) 15 min steps
		KHourSelect(v-model="_time2" :step="15")
		.selected-value
			strong Selected: 
			span {{ _time2 || 'None' }}
	
	KPanel
		preset(#header) 12-hour format
		KHourSelect(v-model="_time3" format="hh:mm A")
		.selected-value
			strong Selected: 
			span {{ _time3 || 'None' }}
	
	KPanel
		preset(#header) Custom range (09:00 to 17:00, 60 min steps)
		KHourSelect(v-model="_time4" startHour="09:00" endHour="17:00" :step="60")
		.selected-value
			strong Selected: 
			span {{ _time4 || 'None' }}

</template>

<script lang="ts" setup>
const _time1 = ref('')
const _time2 = ref('')
const _time3 = ref('')
const _time4 = ref('')
</script>

<style lang="scss" scoped>
.selected-value {
	margin-top: 12px;
	padding: 8px;
	background-color: var(--bg-light, #f8f9fa);
	border-radius: 4px;
}
</style>
