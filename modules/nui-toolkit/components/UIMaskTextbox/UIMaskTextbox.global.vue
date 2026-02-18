<script lang="ts" setup>
import { useUIMaskTextboxLogic, UIMaskTextboxDefaultProps, type UIMaskTextboxProps, type UIMaskTextboxEmits } from './UIMaskTextbox.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIMaskTextboxDefault from '@nui/toolkit/templates/default/components/UIMaskTextbox/UIMaskTextbox.vue'

const props = defineProps(UIMaskTextboxDefaultProps)
const emit = defineEmits<UIMaskTextboxEmits>()

// Use the logic composable
const { maskedValue, handleClear, placeholder, showClear } = useUIMaskTextboxLogic(props as UIMaskTextboxProps, emit)

// Dynamically load the template component
const templateComponent = useTemplateComponent('UIMaskTextbox', UIMaskTextboxDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
	maskedValue: maskedValue.value,
	placeholder: placeholder.value,
	showClear: showClear.value,
	mask: props.mask,
}))
</script>

<template lang="pug">
component(
	:is="templateComponent" 
	v-bind="templateProps" 
	@update:maskedValue="maskedValue = $event"
	@clear="handleClear"
)
</template>
