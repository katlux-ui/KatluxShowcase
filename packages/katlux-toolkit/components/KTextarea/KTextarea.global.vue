<script setup lang="ts">
import { useUITextareaLogic, KTextareaDefaultProps, type KTextareaProps, type KTextareaEmits } from './KTextarea.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KTextareaDefault from '@katlux/toolkit/templates/default/components/KTextarea/KTextarea.vue'

const props = defineProps(KTextareaDefaultProps)
const emit = defineEmits<KTextareaEmits>()

// Use the logic composable
const { text } = useUITextareaLogic(props as KTextareaProps, emit)

// Dynamically load the template component
const templateComponent = useTemplateComponent('KTextarea', KTextareaDefault)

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
