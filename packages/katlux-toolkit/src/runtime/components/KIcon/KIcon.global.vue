<script lang="ts" setup>
import { useUIIconLogic, KIconDefaultProps, type KIconProps } from './KIcon.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KIconDefault from '@katlux/toolkit/presets/default/components/KIcon/KIcon.vue'

const props = defineProps(KIconDefaultProps)

const { widthPx, heightPx, iconComponent } = useUIIconLogic(props as KIconProps)

const presetComponent = usePresetComponent('KIcon', KIconDefault)

const templateProps = computed(() => ({
	widthPx: widthPx.value,
	heightPx: heightPx.value,
	iconComponent: iconComponent.value,
	rotate: props.rotate
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
</template>
