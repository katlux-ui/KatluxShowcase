<script lang="ts" setup>
import { useKComboboxLogic, KComboboxDefaultProps, type KComboboxProps, type KComboboxEmits } from './KCombobox.logic'
import type { DomTargetLike } from '@katlux/toolkit/types'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, ref, watch } from 'vue'
import KComboboxDefault from '../../presets/default/components/KCombobox/KCombobox.vue'
import { focusTarget } from '../../utils/dom'

const props = defineProps(KComboboxDefaultProps)
const emit = defineEmits<KComboboxEmits>()
const presetRef = ref<DomTargetLike>(null)

// Use the logic composable
const {
	isOptionsOpen,
	focusRequestId,
	searchtext,
	selectItem,
	isSelected,
	getSelectedContent,
	toggleDropdown,
	closeDropdown,
	highlightedIndex,
	onKeyDown,
	setHighlightedIndex,
	filteredOptions,
	loading,
	loadingMore,
	initialLoading,
	canLoadMore,
	loadMore,
	virtualScrollState,
} = useKComboboxLogic(props as KComboboxProps, emit)

watch(isOptionsOpen, (newVal) => {
	emit('update:isOptionsOpen', newVal)
})

defineExpose({
	virtualScrollState,
	searchtext,
	isOptionsOpen,
	selectItem,
	toggleDropdown,
	closeDropdown,
	focus: () => focusTarget(presetRef.value)
})

// Dynamically load the preset component
const presetComponent = usePresetComponent('KCombobox', KComboboxDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	label: props.label,
	disabled: props.disabled,
	isOptionsOpen: isOptionsOpen.value,
	focusRequestId: focusRequestId.value,
	highlightedIndex: highlightedIndex.value,
	onKeyDown,
	setHighlightedIndex,
	labelField: props.labelField,
	placeholder: props.placeholder,
	searchbox: props.searchbox,
	searchPlaceholder: props.searchPlaceholder,
	searchtext: searchtext.value,
	filteredOptions: filteredOptions.value,
	getSelectedContent,
	toggleDropdown,
	closeDropdown,
	selectItem,
	isSelected,
	loading: loading.value,
	loadingMore: loadingMore.value,
	initialLoading: initialLoading.value,
	canLoadMore: canLoadMore.value,
	loadMore,
	virtualScroll: props.virtualScroll,
	itemHeight: props.itemHeight,
	buffer: props.buffer,
	teleportTo: props.teleportTo,
	valueField: props.valueField,
	validation: props.validation,
	validationText: props.validationText,
	fullWidth: props.fullWidth,
	maxHeight: props.maxHeight,
}))

function updateSearchText(val: string) {
	searchtext.value = val
}

function updateIsOptionsOpen(val: boolean) {
	isOptionsOpen.value = val
}
</script>

<template lang="pug">
component(:is="presetComponent" ref="presetRef" v-bind="{...templateProps, ...$attrs}" @update:searchtext="updateSearchText" @update:isOptionsOpen="updateIsOptionsOpen" @blur="emit('blur', $event)")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
