<script lang="ts" setup>
import { useUIAccordionItemLogic, KAccordionItemDefaultProps, type KAccordionItemProps } from './KAccordionItem.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KAccordionItemDefault from '@katlux/toolkit/templates/default/components/KAccordion/KAccordionItem.vue'

const props = defineProps(KAccordionItemDefaultProps)

const { isOpen, toggleAccordion } = useUIAccordionItemLogic(props as KAccordionItemProps)

const templateComponent = useTemplateComponent('KAccordionItem', KAccordionItemDefault)

const templateProps = computed(() => ({
	title: props.title,
	isOpen: isOpen.value,
	toggleAccordion
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
