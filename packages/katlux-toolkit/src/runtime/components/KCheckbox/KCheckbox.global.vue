<script setup lang="ts">
import { useKCheckboxLogic, KCheckboxDefaultProps, type KCheckboxProps } from './KCheckbox.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KCheckboxDefault from '../../presets/default/components/KCheckbox/KCheckbox.vue'

const props = defineProps(KCheckboxDefaultProps)
const model = defineModel()

// Use the logic composable
const { isDisabled, checkboxValue } = useKCheckboxLogic(props as KCheckboxProps, model)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KCheckbox', KCheckboxDefault)

defineEmits<{
	(e: 'blur', event: FocusEvent): void
}>()

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	model: model.value,
	checkboxValue: checkboxValue.value,
	isDisabled: isDisabled.value,
	validation: props.validation,
	validationText: props.validationText,
	label: props.label,
	idKey: props.idKey,
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps" @update:model="model = $event" @blur="$emit('blur', $event)")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
