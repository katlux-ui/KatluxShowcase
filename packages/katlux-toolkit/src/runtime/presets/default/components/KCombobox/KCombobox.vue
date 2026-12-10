<template lang="pug">
.KCombobox-wrapper
	label.k-input-label(v-if="label" :for="comboboxId") {{ label }}
	.KCombobox(ref="activatorRef" :class="{ disabled: disabled, open: isOptionsOpen, ... (validation ? { [`is-${validation}`]: true } : {}) }")
		.KCombobox__selected-content-container(
			ref="triggerRef"
			:id="comboboxId"
			@click.stop="toggleDropdown"
			@keydown="onKeyDown"
			@blur="emit('blur', $event)"
			role="combobox"
			:aria-label="$attrs['aria-label'] || label || placeholder || t('Select option')"
			:aria-expanded="isOptionsOpen"
			aria-haspopup="listbox"
			:aria-controls="listboxId"
			:aria-activedescendant="highlightedIndex !== undefined && highlightedIndex >= 0 ? `${listboxId}-opt-${highlightedIndex}` : undefined"
			:aria-disabled="disabled"
			:tabindex="disabled ? -1 : 0"
		)
			KGrid(align="center" justify="space-between").KCombobox__trigger-grid
				KGrid(align="center" wrap="no-wrap").KCombobox__selected-content 
					template(v-if="getSelectedContent().length>0")
						.KCombobox__selected-content-item(
							v-for="(item, index) in getSelectedContent()"
							:key="item.value || item.id || index"
						) {{ item[labelField] }}
					.KCombobox__selected-content-placeholder(v-else) {{placeholder}}
				KIcon(iconname="chevron" width="20" height="20").chevron
		KDropdown(v-model:isOpen="isOptionsOpenModel" :anchorEl="activatorRef" :fullWidth="fullWidth" :teleportTo="teleportTo" :maxHeight="maxHeight").KCombobox__options
			template(v-if="slots.default")
				slot(name="default")
			KComboboxList(
				v-else
				:listboxId="listboxId"
				:searchbox="searchbox"
				:searchPlaceholder="searchPlaceholder"
				v-model:searchtext="searchtextModel"
				:loading="loading"
				:loadingMore="loadingMore"
				:initialLoading="initialLoading"
				:canLoadMore="canLoadMore"
				:loadMore="loadMore"
				:virtualScroll="virtualScroll"
				:itemHeight="itemHeight"
				:buffer="buffer"
				:filteredOptions="filteredOptions"
				:labelField="labelField"
				:selectItem="selectItem"
				:isSelected="isSelected"
				:highlightedIndex="highlightedIndex"
				:onKeyDown="onKeyDown"
				:setHighlightedIndex="setHighlightedIndex"
			)
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
import { computed, ref, useSlots, watch, useId, getCurrentInstance } from 'vue'
import { focusTarget, type DomTargetLike } from '#toolkit/utils/dom'
import KComboboxList from './KComboboxList.vue'
import type { ComboboxItem } from '#toolkit/components/KCombobox/KCombobox.logic'

const instance = getCurrentInstance()
const t = (key: string) => {
	const gp = instance?.appContext.config.globalProperties as { $t?: (key: string) => string } | undefined
	return gp?.$t ? gp.$t(key) : key
}
const activatorRef = ref<DomTargetLike>(null)
const triggerRef = ref<{ focus?: () => void } | null>(null)
const slots = useSlots()
const comboboxId = useId()
const listboxId = `${comboboxId}-listbox`

const props = withDefaults(defineProps<{
	label?: string
	disabled: boolean
	isOptionsOpen: boolean
	focusRequestId?: number
	labelField: string
	valueField?: string
	placeholder: string
	searchbox: boolean
	searchPlaceholder: string
	searchtext: string
	filteredOptions: ComboboxItem[]
	getSelectedContent: () => ComboboxItem[]
	toggleDropdown: () => void
	closeDropdown: () => void
	selectItem: (option: ComboboxItem) => void
	isSelected: (option: ComboboxItem) => boolean
	loading: boolean
	loadingMore?: boolean
	initialLoading?: boolean
	canLoadMore?: boolean
	loadMore?: () => void
	virtualScroll?: boolean
	itemHeight?: number
	buffer?: number
	teleportTo?: string
	fullWidth: boolean
	highlightedIndex?: number
	onKeyDown?: (e: KeyboardEvent) => void
	setHighlightedIndex?: (idx: number) => void
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	maxHeight?: number
}>(), {
	virtualScroll: true,
	itemHeight: 40,
	buffer: 5,
	loadingMore: false,
	initialLoading: false,
	canLoadMore: false,
})

const emit = defineEmits<{
	(e: 'update:searchtext', value: string): void
	(e: 'update:isOptionsOpen', value: boolean): void
	(e: 'blur', event: FocusEvent): void
}>()

const searchtextModel = computed({
	get: () => props.searchtext,
	set: (value) => emit('update:searchtext', value)
})

const isOptionsOpenModel = computed({
	get: () => props.isOptionsOpen,
	set: (value) => emit('update:isOptionsOpen', value)
})

watch(() => props.focusRequestId, (reqId, prevReqId) => {
	if (reqId && reqId !== prevReqId) {
		focusTarget(triggerRef.value)
	}
})

defineExpose({
	focus: () => focusTarget(triggerRef.value)
})
</script>

<style lang="scss" scoped>
.KCombobox-wrapper {
	display: flex;
	flex-direction: column;
	flex: 1;
	min-width: var(--input-min-width, 140px);
}

.KCombobox {
	box-sizing: border-box;
	border: var(--input-border);
	border-radius: var(--input-border-radius);
	padding: 0px var(--component-gap);

	background-color: var(--input-bg);
	height: var(--input-height);
	position: relative;
	transition: all var(--transition-fast, 0.2s ease);

	&:focus-within, &.open {
		border-color: var(--input-focus-border-color);
		box-shadow: var(--input-focus-shadow);
	}

	&:hover:not(.open) {
		border-color: var(--input-hover-border-color);
	}
	
	&__selected-content-container {
		cursor: pointer;

		box-sizing: border-box;
		height: 100%;
	}
	&__trigger-grid {
		height: 100%;
		width: 100%;
	}
	.chevron {
		transform: rotate(90deg);
		transition: transform 0.3s ease-in-out;
		flex-shrink: 0;
		min-width: 20px;
	}
	&.open {
		.chevron {
			transform: rotate(270deg);
		}
	}
	&.disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	&__selected-content {
		height: 100%;
		max-width: calc(100% - 40px);
		text-overflow: ellipsis;
		overflow: hidden;
		white-space: nowrap;
		gap: var(--component-gap);
		&-item {
			padding: calc(var(--component-gap) / 2);
			border: var(--input-border);
			border-radius: var(--input-border-radius);
			background-color: var(--input-button-bg);
			&:hover {
				background-color: var(--input-button-hover-bg);
			}
		}
	}
	&__selected-content-placeholder {
		color: var(--font-color-secondary);
	}
}
</style>
