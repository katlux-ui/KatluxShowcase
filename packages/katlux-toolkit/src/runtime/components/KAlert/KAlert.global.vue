<script lang="ts" setup>
import { usePresetComponent } from '../../composables/usePresetComponent'
import KAlertDefault from '../../presets/default/components/KAlert/KAlert.vue'
import type { KAlertProps, KAlertEmits } from './KAlert.logic'
import { KAlertDefaultProps } from './KAlert.logic'

const props = withDefaults(defineProps<KAlertProps>(), {
	modelValue: true,
	type: 'info',
	dismissible: false,
	hideIcon: false
})
const emit = defineEmits<KAlertEmits>()
const presetComponent = usePresetComponent('KAlert', KAlertDefault)
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="props" 
	@update:modelValue="emit('update:modelValue', $event)" 
	@dismiss="emit('dismiss')"
)
	slot
</template>
