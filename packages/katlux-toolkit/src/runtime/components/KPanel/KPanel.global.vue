<script lang="ts" setup>
import { useKPanelLogic, type KPanelProps } from './KPanel.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KPanelDefault from '../../presets/default/components/KPanel/KPanel.vue'

const props = withDefaults(defineProps<KPanelProps>(), {
	title: '',
	noGap: true,
	flexContent: false,
	scrollable: false,
	color: 'default'
})

const presetComponent = usePresetComponent('KPanel', KPanelDefault)

const templateProps = computed(() => ({
	title: props.title,
	noGap: props.noGap,
	flexContent: props.flexContent,
	scrollable: props.scrollable,
	color: props.color
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
