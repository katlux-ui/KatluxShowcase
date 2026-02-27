<script lang="ts" setup>
import { useUIGridLogic, KGridDefaultProps, type KGridProps } from './KGrid.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KGridDefault from '@katlux/toolkit/presets/default/components/KGrid/KGrid.vue'

const props = defineProps(KGridDefaultProps)

const { classes } = useUIGridLogic(props as KGridProps)

const presetComponent = usePresetComponent('KGrid', KGridDefault)

const templateProps = computed(() => ({
	classes: classes.value
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
