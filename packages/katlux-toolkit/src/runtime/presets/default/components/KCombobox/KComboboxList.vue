<template lang="pug">
.KCombobox__options-content
	KTextbox(v-if="searchbox" ref="searchInputRef" v-model="searchtextModel" :placeholder="searchPlaceholder" :showClear="true" @keydown="onKeyDown && onKeyDown($event, true)")
	.KCombobox__loading(v-if="initialLoading || (loading && filteredOptions.length === 0)")
		.KCombobox__loading-spinner
	.KCombobox__empty(v-else-if="filteredOptions.length === 0")
		span.KCombobox__empty-text {{ t('No result') }}
	ul.KCombobox__options-list(
		v-else
		ref="listRef"
		role="listbox"
		:id="effectiveListboxId"
		:style="{ '--top-spacer': `${topSpacerHeight}px`, '--bottom-spacer': `${bottomSpacerHeight}px`, '--k-combobox-item-height': `${itemH}px` }"
		@scroll.passive="onScroll"
	)
		li.KCombobox__virtual-spacer.is-top(v-if="topSpacerHeight > 0" role="presentation")
		li.KCombobox__options-list-item(
			v-for="(option, index) in visibleOptions"
			:key="getItemKey(option, startIndex + index)"
			:id="`${effectiveListboxId}-opt-${startIndex + index}`"
			role="option"
			:aria-selected="isSelected(option) ? 'true' : 'false'"
			:class="{ 'is-highlighted': (startIndex + index) === highlightedIndex }"
			@mouseenter="setHighlightedIndex && setHighlightedIndex(startIndex + index)"
			@click.stop="selectItem(option)"
		)
			KGrid(align="center" justify="space-between" wrap="nowrap")
				span.KCombobox__options-list-item__text {{ option[labelField] }}
				KIcon(iconname="check" width="12" height="12" :class="{'visible': isSelected(option)}")
		li.KCombobox__virtual-spacer.is-bottom(v-if="bottomSpacerHeight > 0" role="presentation")
		li.KCombobox__loading-more(v-if="loadingMore" role="status")
			.KCombobox__loading-spinner.is-small
</template>

<script lang="ts" setup>
import { computed, ref, onMounted, onBeforeUnmount, watch, useId } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { focusTarget } from '#toolkit/utils/dom'
import type { ComboboxItem } from '#toolkit/components/KCombobox/KCombobox.logic'

const { t } = useKatluxI18n()

const props = withDefaults(defineProps<{
	listboxId?: string
	searchbox: boolean
	searchtext: string
	searchPlaceholder: string
	loading: boolean
	loadingMore?: boolean
	initialLoading?: boolean
	canLoadMore?: boolean
	loadMore?: () => void
	virtualScroll?: boolean
	itemHeight?: number
	buffer?: number
	filteredOptions: ComboboxItem[]
	labelField: string
	selectItem: (option: ComboboxItem) => void
	isSelected: (option: ComboboxItem) => boolean
	highlightedIndex?: number
	onKeyDown?: (e: KeyboardEvent, fromSearchInput?: boolean) => void
	setHighlightedIndex?: (idx: number) => void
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
}>()

const generatedListboxId = useId()
const effectiveListboxId = computed(() => props.listboxId || generatedListboxId)

const searchtextModel = computed({
	get: () => props.searchtext,
	set: (value) => emit('update:searchtext', value)
})

const searchInputRef = ref<{ focus?: () => void } | null>(null)
const listRef = ref<{ scrollTop: number; scrollHeight: number; clientHeight: number } | null>(null)
const scrollTop = ref(0)
const containerHeight = ref(200)

const totalCount = computed(() => props.filteredOptions?.length || 0)
const itemH = computed(() => props.itemHeight || 40)
const buf = computed(() => props.buffer ?? 5)

const startIndex = computed(() => {
	if (!props.virtualScroll) return 0
	return Math.max(0, Math.floor(scrollTop.value / itemH.value) - buf.value)
})

const visibleCount = computed(() => {
	if (!props.virtualScroll) return totalCount.value
	return Math.ceil(containerHeight.value / itemH.value) + 2 * buf.value + 1
})

const endIndex = computed(() => {
	if (!props.virtualScroll) return totalCount.value
	return Math.min(totalCount.value, startIndex.value + visibleCount.value)
})

const visibleOptions = computed(() => {
	if (!props.filteredOptions || props.filteredOptions.length === 0) return []
	if (!props.virtualScroll) return props.filteredOptions
	return props.filteredOptions.slice(startIndex.value, endIndex.value)
})

const topSpacerHeight = computed(() => {
	if (!props.virtualScroll) return 0
	return startIndex.value * itemH.value
})

const bottomSpacerHeight = computed(() => {
	if (!props.virtualScroll) return 0
	return Math.max(0, (totalCount.value - endIndex.value) * itemH.value)
})

function getItemKey(option: ComboboxItem | null | undefined, fallbackIndex: number): string | number {
	if (!option) return fallbackIndex
	if (option.id !== undefined && option.id !== null) {
		return typeof option.id === 'number' ? option.id : String(option.id)
	}
	if (option.value !== undefined && option.value !== null) {
		return typeof option.value === 'number' ? option.value : String(option.value)
	}
	if (props.labelField && option[props.labelField] !== undefined) {
		return `${String(option[props.labelField])}-${fallbackIndex}`
	}
	return fallbackIndex
}

function onScroll() {
	const target = listRef.value
	if (!target) return
	scrollTop.value = target.scrollTop

	const threshold = 60
	const distanceToBottom = target.scrollHeight - (target.scrollTop + target.clientHeight)
	if (distanceToBottom <= threshold && props.canLoadMore && typeof props.loadMore === 'function') {
		props.loadMore()
	}
}

watch(() => props.searchtext, () => {
	if (listRef.value) {
		listRef.value.scrollTop = 0
		scrollTop.value = 0
	}
})

watch(() => props.highlightedIndex, (idx) => {
	if (idx === undefined || idx < 0 || !listRef.value) return
	const targetTop = idx * itemH.value
	const targetBottom = targetTop + itemH.value
	const currentTop = listRef.value.scrollTop
	const currentBottom = currentTop + containerHeight.value
	if (targetTop < currentTop) {
		listRef.value.scrollTop = targetTop
	} else if (targetBottom > currentBottom) {
		listRef.value.scrollTop = Math.max(0, targetBottom - containerHeight.value)
	}
})

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
	if (props.searchbox && typeof requestAnimationFrame !== 'undefined') {
		requestAnimationFrame(() => {
			focusTarget(searchInputRef.value)
		})
	}

	if (listRef.value) {
		containerHeight.value = listRef.value.clientHeight || 200
		if (typeof ResizeObserver !== 'undefined' && typeof Element !== 'undefined' && listRef.value instanceof Element) {
			resizeObserver = new ResizeObserver((entries) => {
				for (const entry of entries) {
					if (entry.contentRect.height > 0) {
						containerHeight.value = entry.contentRect.height
					}
				}
			})
			resizeObserver.observe(listRef.value)
		}
	}
})

onBeforeUnmount(() => {
	if (resizeObserver) {
		resizeObserver.disconnect()
		resizeObserver = null
	}
})
</script>

<style lang="scss" scoped>
.KCombobox__options {
	&-content {
		margin: -var(--grid-gap);
		display: flex;
		flex-direction: column;
		min-height: 0;
		flex: 1;
		overflow: hidden;
	}
	&-list {
		overflow-y: auto;
		flex: 1;
		min-height: 0;
		margin: 0;
		padding: 0;
		list-style: none;

		&-item {
			cursor: pointer;
			height: var(--k-combobox-item-height, 40px);
			padding: 10px;
			box-sizing: border-box;

			border-bottom: 1px solid var(--border-color-light);
			&:hover,
			&.is-highlighted {
				background-color: var(--background-color-medium);
			}
			&:last-child {
				border-bottom: none;
			}
			&__text {
				text-overflow: ellipsis;
				overflow: hidden;
				white-space: nowrap;	
			}
		}

		.KIcon {
			visibility: hidden;
			&.visible {
				visibility: visible;
				width: 12px;
			}
		}
	}
}

.KCombobox__virtual-spacer {
	list-style: none;
	padding: 0;
	margin: 0;
	pointer-events: none;
	border: none;
	&.is-top {
		height: var(--top-spacer, 0px);
	}
	&.is-bottom {
		height: var(--bottom-spacer, 0px);
	}
}

.KCombobox__empty {
	padding: var(--component-gap);
	text-align: center;
	color: var(--font-color-secondary);
	font-size: var(--font-size-sm, 0.875rem);
}

.KCombobox__loading {
	padding: 10px;
	display: flex;
	justify-content: center;
	align-items: center;

	&-spinner {
		width: 20px;
		height: 20px;
		border: 2px solid var(--border-color-light);
		border-top-color: var(--primary-color-500);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;

		&.is-small {
			width: 16px;
			height: 16px;
			border-width: 2px;
		}
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
}

.KCombobox__loading-more {
	list-style: none;
	padding: calc(var(--component-gap) / 2);
	display: flex;
	justify-content: center;
	align-items: center;
}
</style>
