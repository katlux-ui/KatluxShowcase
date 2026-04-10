<script setup lang="ts">
import { useKTextboxLogic, KTextboxDefaultProps, type KTextboxProps, type KTextboxEmits } from './KTextbox.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KTextboxDefault from '../../presets/default/components/KTextbox/KTextbox.vue'

const props = defineProps(KTextboxDefaultProps)
const emit = defineEmits<KTextboxEmits>()

// Use the logic composable
const { text, showClearIcon, clear } = useKTextboxLogic(props as KTextboxProps, emit)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KTextbox', KTextboxDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	text: text.value,
	showClearIcon: showClearIcon.value,
	clear,
	placeholder: props.placeholder,
	type: props.type,
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="{ ...templateProps, ...$attrs }" @update:text="text = $event")
</template>
