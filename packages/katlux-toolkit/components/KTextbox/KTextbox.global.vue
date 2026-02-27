<script setup lang="ts">
import { useUITextboxLogic, KTextboxDefaultProps, type KTextboxProps, type KTextboxEmits } from './KTextbox.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KTextboxDefault from '@katlux/toolkit/presets/default/components/KTextbox/KTextbox.vue'

const props = defineProps(KTextboxDefaultProps)
const emit = defineEmits<KTextboxEmits>()

// Use the logic composable
const { text, showClearIcon, clear } = useUITextboxLogic(props as KTextboxProps, emit)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KTextbox', KTextboxDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	text: text.value,
	showClearIcon: showClearIcon.value,
	clear,
	placeholder: props.placeholder,
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps" @update:text="text = $event")
</template>
