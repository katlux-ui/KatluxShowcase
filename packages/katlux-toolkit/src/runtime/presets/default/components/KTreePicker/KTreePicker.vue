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
import type { ADataProvider, TTreeRow } from '@katlux/providers'
import type { ComboboxItem, IDataProviderLike } from '@katlux/toolkit/types'

// Props passed from global component (which handles the logic)
const props = defineProps<{
	label?: string
	// Tree specific
	dataProvider: ADataProvider
	idKey?: string
	parentKey?: string
	iconField?: string
	
	// Combobox Logic Props
	modelValue?: unknown
	disabled: boolean
	isOptionsOpen: boolean
	labelField: string
	valueField?: string
	placeholder: string
	searchbox: boolean
	searchPlaceholder: string
	multiSelect: boolean
	searchtext: string
	filteredOptions: ComboboxItem[]
	getSelectedContent: () => ComboboxItem[]
	toggleDropdown: () => void
	closeDropdown: () => void
	selectItem: (option: ComboboxItem) => void
	isSelected: (option: ComboboxItem) => boolean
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
	(e: 'update:modelValue', value: unknown): void
	(e: 'update:expandedNodes', value: Set<string | number> | (string | number)[]): void
	(e: 'update:searchtext', value: string): void
	(e: 'update:isOptionsOpen', value: boolean): void
	(e: 'node-toggle', nodeId: string | number): void
}>()

const searchtextModel = computed({
	get: () => props.searchtext,
	set: (value) => emit('update:searchtext', value)
})

const isOptionsOpenModel = computed({
	get: () => props.isOptionsOpen,
	set: (value) => emit('update:isOptionsOpen', value)
})

function onTreeSelect(node: TTreeRow) {
	props.selectItem(node)
}

function extractArrayLength(source: readonly unknown[] | { value?: readonly unknown[] } | undefined): number | undefined {
	if (!source) return undefined
	if (Array.isArray(source)) return source.length
	if (typeof source === 'object' && 'value' in source && Array.isArray(source.value)) {
		return source.value.length
	}
	return undefined
}

function getVisibleCount(): number {
	const dp = props.dataProvider as unknown as IDataProviderLike | undefined
	if (!dp) return 0
	return (
		extractArrayLength(dp.allVisibleRows) ??
		extractArrayLength(dp.allVisibleNodes) ??
		extractArrayLength(dp.visibleRows) ??
		extractArrayLength(dp.pageData) ??
		0
	)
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

function onExpandedNodesUpdate(val: Set<string | number> | (string | number)[]) {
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
