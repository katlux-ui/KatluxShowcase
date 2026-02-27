<script lang="ts" setup>
import { useUIAccordionLogic, KAccordionDefaultProps, type KAccordionProps } from './KAccordion.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KAccordionDefault from '@katlux/toolkit/presets/default/components/KAccordion/KAccordion.vue'

const props = defineProps(KAccordionDefaultProps)

useUIAccordionLogic(props as KAccordionProps)

const presetComponent = usePresetComponent('KAccordion', KAccordionDefault)
</script>

<template lang="pug">
component(:is="presetComponent")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
