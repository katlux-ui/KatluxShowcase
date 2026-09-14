<script lang="ts" setup>
import { computed } from 'vue'
import { useKTreeLogic, KTreeDefaultProps, type KTreeProps } from './KTree.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import KTreeDefault from '../../presets/default/components/KTree/KTree.vue'

const props = defineProps(KTreeDefaultProps)

const {
	visibleRows,
	expandedNodes,
	toggleNode
} = useKTreeLogic(props as KTreeProps)

const presetComponent = usePresetComponent('KTree', KTreeDefault)

const templateProps = computed(() => ({
	visibleRows: visibleRows.value,
	expandedNodes: expandedNodes.value,
	labelField: props.labelField,
	iconField: props.iconField,
	idKey: props.idKey,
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
	:is="presetComponent" 
	v-bind="templateProps"
)
	// Passes slots from parent to template (for custom node content)
	template(v-for="(_, slot) in $slots" v-slot:[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
