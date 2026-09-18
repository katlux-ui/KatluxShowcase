<script lang="ts" setup>
import { useKAccordionLogic, KAccordionDefaultProps, type KAccordionProps, type KAccordionEmits } from './KAccordion.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KAccordionDefault from '../../presets/default/components/KAccordion/KAccordion.vue'

const props = defineProps(KAccordionDefaultProps)
const emit = defineEmits<KAccordionEmits>()

const { openIds, toggleItem, isOpen } = useKAccordionLogic(props as KAccordionProps, emit)

defineExpose({
	openIds,
	toggleItem,
	isOpen
})

const presetComponent = usePresetComponent('KAccordion', KAccordionDefault)
</script>

<template lang="pug">
component(:is="presetComponent")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
