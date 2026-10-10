<script lang="ts" setup>
import { computed } from 'vue'
import { useKTreeLogic, KTreeDefaultProps, type KTreeProps, type KTreeEmits } from './KTree.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import KTreeDefault from '../../presets/default/components/KTree/KTree.vue'

const props = defineProps(KTreeDefaultProps)

const emit = defineEmits<KTreeEmits>()

const {
	visibleRows,
	expandedNodes,
	toggleNode,
	selectNode,
	loading
} = useKTreeLogic(props as KTreeProps, emit)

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
	modelValue: props.modelValue,
	selectedNode: props.selectedNode,
	toggleNode,
	selectNode,
	dataProvider: props.dataProvider,
	virtualScroll: props.virtualScroll,
	itemHeight: props.itemHeight,
	viewportHeight: props.viewportHeight,
	buffer: props.buffer,
	loading: loading.value
}))

defineExpose({
	visibleRows,
	expandedNodes,
	toggleNode,
	selectNode,
	loading
})
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="templateProps"
	@select="selectNode"
)
	// Passes slots from parent to template (for custom node content)
	template(v-for="(_, slot) in $slots" v-slot:[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
