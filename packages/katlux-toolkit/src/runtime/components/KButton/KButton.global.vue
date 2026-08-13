<script setup lang="ts">
import { useKButtonLogic, KButtonDefaultProps, type KButtonProps } from './KButton.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KButtonDefault from '../../presets/default/components/KButton/KButton.vue'

const props = defineProps(KButtonDefaultProps)
const emit = defineEmits<{
	(e: 'click'): void
}>()

// Use the logic composable
const { isLink, isDisabled, buttonClasses, onClick } = useKButtonLogic(props as KButtonProps, emit)

// Dynamically load the preset component based on active preset
// This will automatically resolve to:
//   - presets/default/components/KButton/KButton.vue (when activePreset: 'default')
//   - presets/modern/components/KButton/KButton.vue (when activePreset: 'modern')
//   - presets/my-theme/KButton/KButton.vue (when activePreset: 'my-theme')
const presetComponent = usePresetComponent('KButton', KButtonDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	isLink: isLink.value,
	isDisabled: isDisabled.value,
	buttonClasses: buttonClasses.value,
	onClick,
	href: props.href,
	loading: props.loading,
	iconOnly: props.iconOnly,
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
