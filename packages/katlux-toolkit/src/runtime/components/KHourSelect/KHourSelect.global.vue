<script lang="ts" setup>
import { useKHourSelectLogic, KHourSelectDefaultProps, type KHourSelectProps } from './KHourSelect.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KHourSelectDefault from '../../presets/default/components/KHourSelect/KHourSelect.vue'

const props = defineProps(KHourSelectDefaultProps)
const emit = defineEmits<{
	(e: 'update:modelValue', value: string): void
}>()

// Use the logic composable
const {
	timeSlots,
	selectedTime,
	selectTime,
} = useKHourSelectLogic(props as KHourSelectProps)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KHourSelect', KHourSelectDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	label: props.label,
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
	:is="presetComponent" 
	v-bind="templateProps"
)
</template>
