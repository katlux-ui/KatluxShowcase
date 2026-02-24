<script lang="ts" setup>
import { useUIAccordionLogic, KAccordionDefaultProps, type KAccordionProps } from './KAccordion.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KAccordionDefault from '@katlux/toolkit/templates/default/components/KAccordion/KAccordion.vue'

const props = defineProps(KAccordionDefaultProps)

useUIAccordionLogic(props as KAccordionProps)

const templateComponent = useTemplateComponent('KAccordion', KAccordionDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
