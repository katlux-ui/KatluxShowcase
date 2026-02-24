<script lang="ts" setup>
import { useUIIconLogic, KIconDefaultProps, type KIconProps } from './KIcon.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KIconDefault from '@katlux/toolkit/templates/default/components/KIcon/KIcon.vue'

const props = defineProps(KIconDefaultProps)

const { widthPx, heightPx, iconComponent } = useUIIconLogic(props as KIconProps)

const templateComponent = useTemplateComponent('KIcon', KIconDefault)

const templateProps = computed(() => ({
	widthPx: widthPx.value,
	heightPx: heightPx.value,
	iconComponent: iconComponent.value,
	rotate: props.rotate
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps")
</template>
