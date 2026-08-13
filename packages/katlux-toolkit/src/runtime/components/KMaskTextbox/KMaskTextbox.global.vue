<script lang="ts" setup>
import { useKMaskTextboxLogic, KMaskTextboxDefaultProps, type KMaskTextboxProps, type KMaskTextboxEmits } from './KMaskTextbox.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KMaskTextboxDefault from '../../presets/default/components/KMaskTextbox/KMaskTextbox.vue'

const props = defineProps(KMaskTextboxDefaultProps)
const emit = defineEmits<KMaskTextboxEmits>()

// Use the logic composable
const { maskedValue, handleClear, placeholder, showClear } = useKMaskTextboxLogic(props as KMaskTextboxProps, emit)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KMaskTextbox', KMaskTextboxDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	label: props.label,
	maskedValue: maskedValue.value,
	placeholder: placeholder.value,
	showClear: showClear.value,
	mask: props.mask,
	validation: props.validation,
	validationText: props.validationText,
}))
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="{ ...templateProps, ...$attrs }" 
	@update:maskedValue="maskedValue = $event"
	@clear="handleClear"
)
</template>
