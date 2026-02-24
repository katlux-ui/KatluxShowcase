<script lang="ts" setup>
import { useUIPanelLogic, KPanelDefaultProps, type KPanelProps } from './KPanel.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KPanelDefault from '@katlux/toolkit/templates/default/components/KPanel/KPanel.vue'

const props = defineProps(KPanelDefaultProps)
useUIPanelLogic(props as KPanelProps)

const templateComponent = useTemplateComponent('KPanel', KPanelDefault)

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
