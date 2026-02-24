<script lang="ts" setup>
import { useUIGridLogic, KGridDefaultProps, type KGridProps } from './KGrid.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KGridDefault from '@katlux/toolkit/templates/default/components/KGrid/KGrid.vue'

const props = defineProps(KGridDefaultProps)

const { classes } = useUIGridLogic(props as KGridProps)

const templateComponent = useTemplateComponent('KGrid', KGridDefault)

const templateProps = computed(() => ({
	classes: classes.value
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
