<script lang="ts" setup>
import { usePresetComponent } from '../../composables/usePresetComponent'
import KAlertDefault from '../../presets/default/components/KAlert/KAlert.vue'
import type { KAlertProps } from './KAlert.logic'
import { KAlertDefaultProps } from './KAlert.logic'

const props = withDefaults(defineProps<KAlertProps>(), {
	type: 'info',
	dismissible: false,
	hideIcon: false
})
const emit = defineEmits<{ dismiss: [] }>()
const presetComponent = usePresetComponent('KAlert', KAlertDefault)
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="props" @dismiss="emit('dismiss')")
	slot
</template>
