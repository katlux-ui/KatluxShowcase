<script lang="ts" setup>
import { useUIHourSelectLogic, UIHourSelectDefaultProps, type UIHourSelectProps } from './UIHourSelect.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIHourSelectDefault from '@nui/toolkit/templates/default/components/UIHourSelect/UIHourSelect.vue'

const props = defineProps(UIHourSelectDefaultProps)
const emit = defineEmits<{
	(e: 'update:modelValue', value: string): void
}>()

// Use the logic composable
const {
	timeSlots,
	selectedTime,
	selectTime,
} = useUIHourSelectLogic(props as UIHourSelectProps)

// Dynamically load the template component
const templateComponent = useTemplateComponent('UIHourSelect', UIHourSelectDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
	timeSlots: timeSlots.value,
	selectedTime: selectedTime.value,
	selectTime: handleSelectTime,
}))

const handleSelectTime = (time: string) => {
	selectTime(time)
	emit('update:modelValue', time)
}

</script>

<template lang="pug">
component(
	:is="templateComponent" 
	v-bind="templateProps"
)
</template>
