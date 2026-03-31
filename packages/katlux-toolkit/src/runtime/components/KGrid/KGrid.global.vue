<script lang="ts" setup>
import { useKGridLogic, type KGridProps } from './KGrid.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KGridDefault from '../../presets/default/components/KGrid/KGrid.vue'

const props = withDefaults(defineProps<KGridProps>(), {
	direction: 'row',
	wrap: 'wrap',
	flexChild: false,
	align: 'start',
	justify: 'start',
	noGap: false,
})

const { classes } = useKGridLogic(props as KGridProps)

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
