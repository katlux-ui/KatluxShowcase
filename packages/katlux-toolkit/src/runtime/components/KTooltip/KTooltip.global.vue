<script lang="ts" setup>
import { useKTooltipLogic, KTooltipDefaultProps, type KTooltipProps } from './KTooltip.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KTooltipDefault from '../../presets/default/components/KTooltip/KTooltip.vue'

const props = defineProps(KTooltipDefaultProps)

const { visible, wrapperRef, showTooltip, hideTooltip, tooltipStyle } = useKTooltipLogic(props as KTooltipProps)

const presetComponent = usePresetComponent('KTooltip', KTooltipDefault)

const templateProps = computed(() => ({
	visible: visible.value,
	tooltipStyle: tooltipStyle.value,
	showTooltip,
	hideTooltip,
	text: props.text,
	position: props.position,
	disabled: props.disabled,
}))
</script>

<template lang="pug">
component(
	:is="presetComponent"
	v-bind="{ ...templateProps, ...$attrs }"
	@registerWrapperRef="el => wrapperRef = el"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
