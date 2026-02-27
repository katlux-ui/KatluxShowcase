<script lang="ts" setup>
import { computed } from 'vue'
import { useUILoaderLogic, KLoaderDefaultProps, type KLoaderProps } from './KLoader.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import KLoaderDefault from '@katlux/toolkit/presets/default/components/KLoader/KLoader.vue'

const props = defineProps(KLoaderDefaultProps)

const { loaderClasses } = useUILoaderLogic(props as KLoaderProps)

const presetComponent = usePresetComponent('KLoader', KLoaderDefault)

const templateProps = computed(() => ({
	loading: props.loading,
	overlay: props.overlay,
	size: props.size,
	loaderClasses: loaderClasses.value
}))

</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="templateProps"
)
</template>
