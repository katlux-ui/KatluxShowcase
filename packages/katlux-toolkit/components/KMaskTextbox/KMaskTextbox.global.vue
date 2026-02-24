<script lang="ts" setup>
import { useUIMaskTextboxLogic, KMaskTextboxDefaultProps, type KMaskTextboxProps, type KMaskTextboxEmits } from './KMaskTextbox.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KMaskTextboxDefault from '@katlux/toolkit/templates/default/components/KMaskTextbox/KMaskTextbox.vue'

const props = defineProps(KMaskTextboxDefaultProps)
const emit = defineEmits<KMaskTextboxEmits>()

// Use the logic composable
const { maskedValue, handleClear, placeholder, showClear } = useUIMaskTextboxLogic(props as KMaskTextboxProps, emit)

// Dynamically load the template component
const templateComponent = useTemplateComponent('KMaskTextbox', KMaskTextboxDefault)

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
