<script setup lang="ts">
import { useUIButtonLogic, UIButtonDefaultProps, type UIButtonProps } from './UIButton.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIButtonDefault from '@nui/toolkit/templates/default/components/UIButton/UIButton.vue'

const props = defineProps(UIButtonDefaultProps)
const emit = defineEmits<{
	(e: 'click'): void
}>()

// Use the logic composable
const { isLink, isDisabled, buttonClasses, onClick } = useUIButtonLogic(props as UIButtonProps, emit)

// Dynamically load the template component based on active template
// This will automatically resolve to:
//   - templates/default/components/UIButton/UIButton.vue (when activeTemplate: 'default')
//   - templates/modern/components/UIButton/UIButton.vue (when activeTemplate: 'modern')
//   - templates/my-theme/UIButton/UIButton.vue (when activeTemplate: 'my-theme')
const templateComponent = useTemplateComponent('UIButton', UIButtonDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
	isLink: isLink.value,
	isDisabled: isDisabled.value,
	buttonClasses: buttonClasses.value,
	onClick,
	href: props.href,
	loading: props.loading,
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
