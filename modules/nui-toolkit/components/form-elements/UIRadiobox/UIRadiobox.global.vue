<script lang="ts" setup>
import { useUIRadioboxLogic, UIRadioboxDefaultProps, type UIRadioboxProps } from './UIRadiobox.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIRadioboxDefault from '@nui/toolkit/templates/default/components/UIRadiobox/UIRadiobox.vue'

const props = defineProps(UIRadioboxDefaultProps)
const model = defineModel()

// Use the logic composable
const logic = useUIRadioboxLogic(props as UIRadioboxProps, model)

// Dynamically load the template component
const templateComponent = useTemplateComponent('UIRadiobox', UIRadioboxDefault)

// Prepare props to pass to template component
const templateProps = computed(() => ({
	model: model.value,
	label: props.label,
	value: props.value,
	disabled: props.disabled,
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps" v-model="model")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
