<script setup lang="ts">
import { useUITextboxLogic, KTextboxDefaultProps, type KTextboxProps, type KTextboxEmits } from './KTextbox.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KTextboxDefault from '@katlux/toolkit/templates/default/components/KTextbox/KTextbox.vue'

const props = defineProps(KTextboxDefaultProps)
const emit = defineEmits<KTextboxEmits>()

// Use the logic composable
const { text, showClearIcon, clear } = useUITextboxLogic(props as KTextboxProps, emit)

// Dynamically load the template component
const templateComponent = useTemplateComponent('KTextbox', KTextboxDefault)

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
