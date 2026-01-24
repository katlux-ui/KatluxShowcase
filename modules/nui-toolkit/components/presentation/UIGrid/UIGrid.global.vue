<script lang="ts" setup>
import { useUIGridLogic, UIGridDefaultProps, type UIGridProps } from './UIGrid.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIGridDefault from '@nui/toolkit/templates/default/components/UIGrid/UIGrid.vue'

const props = defineProps(UIGridDefaultProps)

const { classes } = useUIGridLogic(props as UIGridProps)

const templateComponent = useTemplateComponent('UIGrid', UIGridDefault)

const templateProps = computed(() => ({
	classes: classes.value
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
