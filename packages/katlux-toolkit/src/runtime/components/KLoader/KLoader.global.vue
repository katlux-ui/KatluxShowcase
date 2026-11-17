<script lang="ts" setup>
import { computed } from 'vue'
import { useKLoaderLogic, KLoaderDefaultProps, type KLoaderProps } from './KLoader.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import KLoaderDefault from '../../presets/default/components/KLoader/KLoader.vue'

const props = defineProps(KLoaderDefaultProps)

const { loaderClasses } = useKLoaderLogic(props as KLoaderProps)

const presetComponent = usePresetComponent('KLoader', KLoaderDefault)

const templateProps = computed(() => ({
	loading: props.loading,
	overlay: props.overlay,
	size: props.size,
	label: props.label,
	loaderClasses: loaderClasses.value
}))

</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="templateProps"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
