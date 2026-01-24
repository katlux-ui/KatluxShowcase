<script setup lang="ts">
import { useUICheckboxLogic, UICheckboxDefaultProps, type UICheckboxProps } from './UICheckbox.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UICheckboxDefault from '@nui/toolkit/templates/default/components/UICheckbox/UICheckbox.vue'

const props = defineProps(UICheckboxDefaultProps)
const model = defineModel()

// Use the logic composable
const { isDisabled, checkboxValue } = useUICheckboxLogic(props as UICheckboxProps, model)

// Dynamically load the template component
const templateComponent = useTemplateComponent('UICheckbox', UICheckboxDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
	model: model.value,
	checkboxValue: checkboxValue.value,
	isDisabled: isDisabled.value,
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps" @update:model="model = $event")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
