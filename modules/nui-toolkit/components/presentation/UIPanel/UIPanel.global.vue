<script lang="ts" setup>
import { useUIPanelLogic, UIPanelDefaultProps, type UIPanelProps } from './UIPanel.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIPanelDefault from '@nui/toolkit/templates/default/components/UIPanel/UIPanel.vue'

const props = defineProps(UIPanelDefaultProps)
useUIPanelLogic(props as UIPanelProps)

const templateComponent = useTemplateComponent('UIPanel', UIPanelDefault)

const templateProps = computed(() => ({
	noGap: props.noGap,
	flexContent: props.flexContent
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
