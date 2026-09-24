<script lang="ts" setup>
import { usePresetComponent } from '../../composables/usePresetComponent'
import KToastContainerDefault from '../../presets/default/components/KToastContainer/KToastContainer.vue'

const presetComponent = usePresetComponent('KToastContainer', KToastContainerDefault)
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="$attrs")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
