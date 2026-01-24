<script lang="ts" setup>
import { useUIAccordionLogic, UIAccordionDefaultProps, type UIAccordionProps } from './UIAccordion.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIAccordionDefault from '@nui/toolkit/templates/default/components/UIAccordion/UIAccordion.vue'

const props = defineProps(UIAccordionDefaultProps)

useUIAccordionLogic(props as UIAccordionProps)

const templateComponent = useTemplateComponent('UIAccordion', UIAccordionDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
