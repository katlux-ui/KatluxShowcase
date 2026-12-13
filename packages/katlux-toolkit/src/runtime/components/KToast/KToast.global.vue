<script lang="ts" setup>
import { useKToastLogic, KToastDefaultProps, type KToastProps, type KToastEmits } from './KToast.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KToastDefault from '../../presets/default/components/KToast/KToast.vue'

const props = defineProps(KToastDefaultProps)
const emit = defineEmits<KToastEmits>()

const { startTimeout, stopTimeout, pause, resume } = useKToastLogic(props as KToastProps, emit)

const presetComponent = usePresetComponent('KToast', KToastDefault)

const templateProps = computed(() => ({
	modelValue: props.modelValue,
	text: props.text,
	title: props.title,
	timeout: props.timeout,
	teleport: props.teleport,
	type: props.type,
	pauseOnHover: props.pauseOnHover
}))

const onClose = () => {
	emit('update:modelValue', false)
	emit('close')
}

defineExpose({
	startTimeout,
	stopTimeout,
	pause,
	resume
})
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="templateProps"
	@update:modelValue="$emit('update:modelValue', $event)"
	@close="onClose"
	@mouseenter="pause"
	@mouseleave="resume"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
