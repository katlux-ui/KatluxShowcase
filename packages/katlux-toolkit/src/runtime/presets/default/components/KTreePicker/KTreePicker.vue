<template lang="pug">
KCombobox(
	:label="label"
	:dataProvider="dataProvider"
	:disabled="disabled"
	v-model:isOptionsOpen="isOptionsOpenModel"
	:labelField="labelField"
	:placeholder="placeholder"
	:searchbox="searchbox"
	:searchtext="searchtext"
	:filteredOptions="filteredOptions"
	:getSelectedContent="getSelectedContent"
	:toggleDropdown="toggleDropdown"
	:closeDropdown="closeDropdown"
	:selectItem="selectItem"
	:isSelected="isSelected"
	:loading="loading"
	:fullWidth="fullWidth"
	:validation="validation"
	:validationText="validationText"
	:maxHeight="dropdownMaxHeight"
)
	.KTreePicker__tree-container(
		:class="{ 'is-virtual': virtualScroll }"
		:style="containerStyle"
	)
		.KTreePicker__search(v-if="searchbox")
			KTextbox(
				v-model="searchtextModel"
				:placeholder="searchPlaceholder"
				showClear
			)
		KTree(
			:dataProvider="dataProvider"
			:idKey="idKey"
			:parentKey="parentKey"
			:labelField="labelField"
			:iconField="iconField"
			:loading="loading"
			:multiSelect="multiSelect"
			:isNodeSelected="isSelected"
			:searchtext="searchtext"
			:selectable="true"
			:virtualScroll="virtualScroll"
			:itemHeight="itemHeight"
			:viewportHeight="treeViewportHeight"
			:buffer="buffer"
			@select="onTreeSelect"
			@node-toggle="onNodeToggle"
			@update:expandedNodes="onExpandedNodesUpdate"
		)
</template>

<script lang="ts" setup>
import { computed, ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'

// Props passed from global component (which handles the logic)
const props = defineProps<{
	label?: string
	// Tree specific
	dataProvider: any 
	idKey?: string
	parentKey?: string
	iconField?: string
	
	// Combobox Logic Props
	modelValue?: any
	disabled: boolean
	isOptionsOpen: boolean
	labelField: string
	valueField?: string
	placeholder: string
	searchbox: boolean
	searchPlaceholder: string
	multiSelect: boolean
	searchtext: string
	filteredOptions: any[]
	getSelectedContent: () => any[]
	toggleDropdown: () => void
	closeDropdown: () => void
	selectItem: (option: any) => void
	isSelected: (option: any) => boolean
	loading: boolean
	closeOnSelect: boolean
	fullWidth: boolean
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
}>()

const emit = defineEmits<{
	(e: 'update:modelValue', value: any): void
	(e: 'update:searchtext', value: string): void
	(e: 'update:isOptionsOpen', value: boolean): void
	(e: 'node-toggle', nodeId: string | number): void
	(e: 'update:expandedNodes', value: any): void
}>()

const searchtextModel = computed({
	get: () => props.searchtext,
	set: (value) => emit('update:searchtext', value)
})

const isOptionsOpenModel = computed({
	get: () => props.isOptionsOpen,
	set: (value) => emit('update:isOptionsOpen', value)
})

function onTreeSelect(node: any) {
	props.selectItem(node)
}

function getVisibleCount(): number {
	const dp = props.dataProvider as any
	if (!dp) return 0
	if (Array.isArray(dp.allVisibleRows)) return dp.allVisibleRows.length
	if (Array.isArray(dp.allVisibleRows?.value)) return dp.allVisibleRows.value.length
	if (Array.isArray(dp.allVisibleNodes)) return dp.allVisibleNodes.length
	if (Array.isArray(dp.allVisibleNodes?.value)) return dp.allVisibleNodes.value.length
	if (Array.isArray(dp.visibleRows)) return dp.visibleRows.length
	if (Array.isArray(dp.visibleRows?.value)) return dp.visibleRows.value.length
	if (Array.isArray(dp.pageData)) return dp.pageData.length
	if (Array.isArray(dp.pageData?.value)) return dp.pageData.value.length
	return 0
}

const calculatedHeight = ref<number>(props.viewportHeight || 300)

function recalculateHeight() {
	const count = getVisibleCount()
	const itemH = props.itemHeight || 32
	const maxH = props.viewportHeight || 300

	if (count <= 0) {
		calculatedHeight.value = Math.min(maxH, itemH * 2)
		return
	}

	const rawHeight = count * itemH
	calculatedHeight.value = Math.min(maxH, rawHeight)
}

const treeViewportHeight = computed(() => calculatedHeight.value)

const containerStyle = computed(() => {
	const searchH = props.searchbox ? 44 : 0
	const padding = 20
	const totalH = calculatedHeight.value + searchH + padding
	return {
		maxHeight: `${totalH}px`,
		height: props.virtualScroll ? `${totalH}px` : 'auto'
	}
})

const dropdownMaxHeight = computed(() => {
	return (props.viewportHeight || 300) + (props.searchbox ? 44 : 0) + 40
})

function onNodeToggle(nodeId: string | number) {
	recalculateHeight()
	nextTick(() => recalculateHeight())
	emit('node-toggle', nodeId)
}

function onExpandedNodesUpdate(val: any) {
	recalculateHeight()
	nextTick(() => recalculateHeight())
	emit('update:expandedNodes', val)
}

let unsubscribe: (() => void) | null = null

onMounted(() => {
	recalculateHeight()
	if (props.dataProvider?.subscribe) {
		unsubscribe = props.dataProvider.subscribe(() => {
			recalculateHeight()
		})
	}
})

onBeforeUnmount(() => {
	if (typeof unsubscribe === 'function') {
		unsubscribe()
	}
})

watch(() => props.isOptionsOpen, (open) => {
	if (open) {
		nextTick(recalculateHeight)
	}
})

watch(() => props.searchtext, () => {
	nextTick(recalculateHeight)
})

watch(() => props.viewportHeight, () => {
	recalculateHeight()
})

defineExpose({
	recalculateHeight,
	calculatedHeight,
	treeViewportHeight
})
</script>

<style lang="scss" scoped>
.KTreePicker__tree-container {
	padding: 10px;
	margin: -var(--grid-gap);
	display: flex;
	flex-direction: column;
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	min-width: 250px;
	background-color: var(--panel-bg-default);
	color: var(--font-color-primary);

	&.is-virtual {
		overflow-y: hidden;
	}
}
</style>
