<script setup lang="ts">
import { useUICheckboxLogic, KCheckboxDefaultProps, type KCheckboxProps } from './KCheckbox.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KCheckboxDefault from '@katlux/toolkit/templates/default/components/KCheckbox/KCheckbox.vue'

const props = defineProps(KCheckboxDefaultProps)
const model = defineModel()

// Use the logic composable
const { isDisabled, checkboxValue } = useUICheckboxLogic(props as KCheckboxProps, model)

// Dynamically load the template component
const templateComponent = useTemplateComponent('KCheckbox', KCheckboxDefault)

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
