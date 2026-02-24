<script lang="ts" setup>
import { useUIHourSelectLogic, KHourSelectDefaultProps, type KHourSelectProps } from './KHourSelect.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KHourSelectDefault from '@katlux/toolkit/templates/default/components/KHourSelect/KHourSelect.vue'

const props = defineProps(KHourSelectDefaultProps)
const emit = defineEmits<{
	(e: 'update:modelValue', value: string): void
}>()

// Use the logic composable
const {
	timeSlots,
	selectedTime,
	selectTime,
} = useUIHourSelectLogic(props as KHourSelectProps)

// Dynamically load the template component
const templateComponent = useTemplateComponent('KHourSelect', KHourSelectDefault)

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
