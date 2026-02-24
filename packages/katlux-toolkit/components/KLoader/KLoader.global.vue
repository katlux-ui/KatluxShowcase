<script lang="ts" setup>
import { computed } from 'vue'
import { useUILoaderLogic, KLoaderDefaultProps, type KLoaderProps } from './KLoader.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import KLoaderDefault from '@katlux/toolkit/templates/default/components/KLoader/KLoader.vue'

const props = defineProps(KLoaderDefaultProps)

const { loaderClasses } = useUILoaderLogic(props as KLoaderProps)

const templateComponent = useTemplateComponent('KLoader', KLoaderDefault)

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
