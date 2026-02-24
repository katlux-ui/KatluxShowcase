<script lang="ts" setup>
import { computed } from 'vue'
import { useUITreeLogic, KTreeDefaultProps, type KTreeProps } from './KTree.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import KTreeDefault from '@katlux/toolkit/templates/default/components/KTree/KTree.vue'

const props = defineProps(KTreeDefaultProps)

const {
	visibleRows,
	expandedNodes,
	toggleNode
} = useUITreeLogic(props as KTreeProps)

const templateComponent = useTemplateComponent('KTree', KTreeDefault)

const templateProps = computed(() => ({
	visibleRows: visibleRows.value,
	expandedNodes: expandedNodes.value,
	labelField: props.labelField,
	iconField: props.iconField,
	disabled: props.disabled,
	multiSelect: props.multiSelect,
	isNodeSelected: props.isNodeSelected,
	selectable: props.selectable,
	searchtext: props.searchtext,
	toggleNode,
	dataProvider: props.dataProvider
}))

</script>

<template lang="pug">
component(
	:is="templateComponent" 
	v-bind="templateProps"
)
	// Passes slots from parent to template (for custom node content)
	template(v-for="(_, slot) in $slots" v-slot:[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
