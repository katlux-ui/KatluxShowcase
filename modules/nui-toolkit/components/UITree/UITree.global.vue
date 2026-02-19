<script lang="ts" setup>
import { computed } from 'vue'
import { useUITreeLogic, UITreeDefaultProps, type UITreeProps } from './UITree.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import UITreeDefault from '@nui/toolkit/templates/default/components/UITree/UITree.vue'

const props = defineProps(UITreeDefaultProps)

const {
	visibleRows,
	expandedNodes,
	toggleNode
} = useUITreeLogic(props as UITreeProps)

const templateComponent = useTemplateComponent('UITree', UITreeDefault)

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
