<script lang="ts" setup>
import { useKToastLogic, KToastDefaultProps, type KToastProps } from './KToast.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KToastDefault from '../../presets/default/components/KToast/KToast.vue'

const props = defineProps(KToastDefaultProps)
const emit = defineEmits(['update:modelValue', 'close'])

const { startTimeout } = useKToastLogic(props as KToastProps, emit)

const presetComponent = usePresetComponent('KToast', KToastDefault)

const templateProps = computed(() => ({
	modelValue: props.modelValue,
	text: props.text,
	timeout: props.timeout,
	teleport: props.teleport,
	type: props.type
}))

const onClose = () => {
	emit('update:modelValue', false)
	emit('close')
}
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="templateProps"
	@update:modelValue="$emit('update:modelValue', $event)"
	@close="onClose"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
