<script lang="ts" setup>
import { usePresetComponent } from '../../composables/usePresetComponent'
import KLayoutDefault from '../../presets/default/components/KLayout/KLayout.vue'

defineProps<{
	scrollMode?: 'window' | 'container'
}>()

const presetComponent = usePresetComponent('KLayout', KLayoutDefault)
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="$attrs" :scrollMode="scrollMode")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
