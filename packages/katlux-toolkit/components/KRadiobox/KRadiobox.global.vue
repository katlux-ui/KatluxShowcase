<script lang="ts" setup>
import { useUIRadioboxLogic, KRadioboxDefaultProps, type KRadioboxProps } from './KRadiobox.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KRadioboxDefault from '@katlux/toolkit/templates/default/components/KRadiobox/KRadiobox.vue'

const props = defineProps(KRadioboxDefaultProps)
const model = defineModel()

// Use the logic composable
const logic = useUIRadioboxLogic(props as KRadioboxProps, model)

// Dynamically load the template component
const templateComponent = useTemplateComponent('KRadiobox', KRadioboxDefault)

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
