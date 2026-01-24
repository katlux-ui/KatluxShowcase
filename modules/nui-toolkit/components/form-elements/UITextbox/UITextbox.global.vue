<script setup lang="ts">
import { useUITextboxLogic, UITextboxDefaultProps, type UITextboxProps, type UITextboxEmits } from './UITextbox.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UITextboxDefault from '@nui/toolkit/templates/default/components/UITextbox/UITextbox.vue'

const props = defineProps(UITextboxDefaultProps)
const emit = defineEmits<UITextboxEmits>()

// Use the logic composable
const { text, showClearIcon, clear } = useUITextboxLogic(props as UITextboxProps, emit)

// Dynamically load the template component
const templateComponent = useTemplateComponent('UITextbox', UITextboxDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
	text: text.value,
	showClearIcon: showClearIcon.value,
	clear,
	placeholder: props.placeholder,
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps" @update:text="text = $event")
</template>
