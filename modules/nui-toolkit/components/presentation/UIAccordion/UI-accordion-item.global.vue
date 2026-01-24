<script lang="ts" setup>
import { useUIAccordionItemLogic, UIAccordionItemDefaultProps, type UIAccordionItemProps } from './UIAccordionItem.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIAccordionItemDefault from '@nui/toolkit/templates/default/components/UIAccordion/UIAccordionItem.vue'

const props = defineProps(UIAccordionItemDefaultProps)

const { isOpen, toggleAccordion } = useUIAccordionItemLogic(props as UIAccordionItemProps)

const templateComponent = useTemplateComponent('UIAccordionItem', UIAccordionItemDefault)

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
