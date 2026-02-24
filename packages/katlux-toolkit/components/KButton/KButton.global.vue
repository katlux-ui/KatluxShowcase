<script setup lang="ts">
import { useUIButtonLogic, KButtonDefaultProps, type KButtonProps } from './KButton.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KButtonDefault from '@katlux/toolkit/templates/default/components/KButton/KButton.vue'

const props = defineProps(KButtonDefaultProps)
const emit = defineEmits<{
	(e: 'click'): void
}>()

// Use the logic composable
const { isLink, isDisabled, buttonClasses, onClick } = useUIButtonLogic(props as KButtonProps, emit)

// Dynamically load the template component based on active template
// This will automatically resolve to:
//   - templates/default/components/KButton/KButton.vue (when activeTemplate: 'default')
//   - templates/modern/components/KButton/KButton.vue (when activeTemplate: 'modern')
//   - templates/my-theme/KButton/KButton.vue (when activeTemplate: 'my-theme')
const templateComponent = useTemplateComponent('KButton', KButtonDefault)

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
