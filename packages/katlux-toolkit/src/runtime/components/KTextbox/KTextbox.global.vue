<script setup lang="ts">
import { useKTextboxLogic, KTextboxDefaultProps, type KTextboxProps, type KTextboxEmits } from './KTextbox.logic'
import type { DomTargetLike } from '@katlux/toolkit/types'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, ref } from 'vue'
import KTextboxDefault from '../../presets/default/components/KTextbox/KTextbox.vue'
import { focusTarget } from '../../utils/dom'

const props = defineProps(KTextboxDefaultProps)
const emit = defineEmits<KTextboxEmits>()
const presetRef = ref<DomTargetLike>(null)

// Use the logic composable
const { text, showClear, clear } = useKTextboxLogic(props as KTextboxProps, emit)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KTextbox', KTextboxDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	label: props.label,
	text: text.value,
	showClear: showClear.value,
	clear,
	loading: props.loading,
	placeholder: props.placeholder,
	type: props.type,
	validation: props.validation,
	validationText: props.validationText,
}))

defineExpose({
	focus: () => focusTarget(presetRef.value)
})
</script>

<template lang="pug">
component(:is="presetComponent" ref="presetRef" v-bind="{ ...templateProps, ...$attrs }" @update:text="text = $event")
</template>
