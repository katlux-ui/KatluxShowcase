<script setup lang="ts">
import { useUITextareaLogic, UITextareaDefaultProps, type UITextareaProps, type UITextareaEmits } from './UITextarea.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UITextareaDefault from '@nui/toolkit/templates/default/components/UITextarea/UITextarea.vue'

const props = defineProps(UITextareaDefaultProps)
const emit = defineEmits<UITextareaEmits>()

// Use the logic composable
const { text } = useUITextareaLogic(props as UITextareaProps, emit)

// Dynamically load the template component
const templateComponent = useTemplateComponent('UITextarea', UITextareaDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
	text: text.value,
	placeholder: props.placeholder,
	rows: props.rows,
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps" @update:text="text = $event")
</template>
