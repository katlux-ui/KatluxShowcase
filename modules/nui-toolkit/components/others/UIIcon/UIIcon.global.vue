<script lang="ts" setup>
import { useUIIconLogic, UIIconDefaultProps, type UIIconProps } from './UIIcon.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIIconDefault from '@nui/toolkit/templates/default/components/UIIcon/UIIcon.vue'

const props = defineProps(UIIconDefaultProps)

const { widthPx, heightPx, iconComponent } = useUIIconLogic(props as UIIconProps)

const templateComponent = useTemplateComponent('UIIcon', UIIconDefault)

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
