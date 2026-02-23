<script lang="ts" setup>
import { computed } from 'vue'
import { useUILoaderLogic, UILoaderDefaultProps, type UILoaderProps } from './UILoader.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import UILoaderDefault from '@nui/toolkit/templates/default/components/UILoader/UILoader.vue'

const props = defineProps(UILoaderDefaultProps)

const { loaderClasses } = useUILoaderLogic(props as UILoaderProps)

const templateComponent = useTemplateComponent('UILoader', UILoaderDefault)

const templateProps = computed(() => ({
	loading: props.loading,
	overlay: props.overlay,
	size: props.size,
	loaderClasses: loaderClasses.value
}))

</script>

<template lang="pug">
component(
	:is="templateComponent" 
	v-bind="templateProps"
)
</template>
