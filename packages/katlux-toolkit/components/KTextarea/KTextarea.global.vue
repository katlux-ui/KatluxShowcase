<script setup lang="ts">
import { useUITextareaLogic, KTextareaDefaultProps, type KTextareaProps, type KTextareaEmits } from './KTextarea.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KTextareaDefault from '@katlux/toolkit/presets/default/components/KTextarea/KTextarea.vue'

const props = defineProps(KTextareaDefaultProps)
const emit = defineEmits<KTextareaEmits>()

// Use the logic composable
const { text } = useUITextareaLogic(props as KTextareaProps, emit)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KTextarea', KTextareaDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	text: text.value,
	placeholder: props.placeholder,
	rows: props.rows,
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps" @update:text="text = $event")
</template>
