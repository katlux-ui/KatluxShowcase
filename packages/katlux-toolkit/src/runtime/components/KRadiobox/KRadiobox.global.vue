<script lang="ts" setup>
import { useKRadioboxLogic, KRadioboxDefaultProps, type KRadioboxProps } from './KRadiobox.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KRadioboxDefault from '../../presets/default/components/KRadiobox/KRadiobox.vue'

const props = defineProps(KRadioboxDefaultProps)
const model = defineModel()

// Use the logic composable
const logic = useKRadioboxLogic(props as KRadioboxProps, model)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KRadiobox', KRadioboxDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	model: model.value,
	label: props.label,
	value: props.value,
	disabled: props.disabled,
	validation: props.validation,
	validationText: props.validationText,
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="{ ...templateProps, ...$attrs }" v-model="model")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
