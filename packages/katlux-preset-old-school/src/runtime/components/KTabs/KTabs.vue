<template lang="pug">
.os-tabs
	.os-tabs__strip(role="tablist" :aria-label="t('Tab Navigation')")
		button.os-tabs__nav-btn(
			v-if="hasOverflow"
			type="button"
			@click="scroll(-1)"
			:aria-label="t('Scroll left')"
		) &lt;
		.os-tabs__scroll(ref="scrollArea")
			button.os-tabs__tab(
				v-for="(item, index) of items"
				:key="index"
				type="button"
				role="tab"
				:aria-selected="isOpen(index)"
				:tabindex="isOpen(index) ? 0 : -1"
				:class="{ 'is-active': isOpen(index) }"
				@click="toggleItem(index)"
				@keydown="handleTabKeyDown($event, index)"
			) {{ item.title }}
		button.os-tabs__nav-btn(
			v-if="hasOverflow"
			type="button"
			@click="scroll(1)"
			:aria-label="t('Scroll right')"
		) &gt;
	.os-tabs__pane
		slot
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import type { OldSchoolKTabsProps } from '../../../../types'

const { t } = useKatluxI18n()

const props = defineProps<OldSchoolKTabsProps>()

const scrollArea = ref<HTMLElement | null>(null)
const hasOverflow = ref(false)
let resizeObserver: ResizeObserver | null = null

const focusTab = (index: number) => {
	if (!scrollArea.value) return
	const buttons = scrollArea.value.querySelectorAll<HTMLElement>('.os-tabs__tab')
	const targetBtn = buttons[index]
	if (targetBtn) {
		targetBtn.focus()
		targetBtn.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' })
	}
}

const handleTabKeyDown = (e: KeyboardEvent, index: number) => {
	if (props.onTabKeyDown) {
		const newIndex = props.onTabKeyDown(e, index)
		if (typeof newIndex === 'number') {
			nextTick(() => {
				focusTab(newIndex)
			})
		}
	}
}

const checkOverflow = () => {
	const el = scrollArea.value
	if (!el) return
	hasOverflow.value = el.scrollWidth > el.offsetWidth + 1
}

onMounted(() => {
	nextTick(() => checkOverflow())
	resizeObserver = new ResizeObserver(() => checkOverflow())
	if (scrollArea.value) {
		resizeObserver.observe(scrollArea.value)
	}
})

onUnmounted(() => {
	resizeObserver?.disconnect()
})

watch(() => props.items.length, async () => {
	await nextTick()
	checkOverflow()
})

const scroll = (direction: number) => {
	scrollArea.value?.scrollBy({ left: 160 * direction, behavior: 'auto' })
}
</script>

<style lang="scss" scoped>
.os-tabs {
	display: flex;
	flex-direction: column;
	max-width: 100%;
	min-width: 0;
}

.os-tabs__strip {
	display: flex;
	align-items: flex-end;
	min-width: 0;
	padding-left: 2px;
	position: relative;
	z-index: 2;
}

.os-tabs__scroll {
	display: flex;
	align-items: flex-end;
	flex: 1 1 auto;
	min-width: 0;
	overflow-x: auto;
	padding-top: 4px;
	-ms-overflow-style: none;
	scrollbar-width: none;

	&::-webkit-scrollbar {
		display: none;
	}
}

.os-tabs__tab {
	appearance: none;
	position: relative;
	background: var(--panel-bg-default);
	color: var(--font-color-primary);
	font-family: var(--font-family);
	font-size: var(--font-size-sm);
	font-weight: var(--font-weight-normal);
	padding: 5px 12px 4px;
	margin: 0 2px -2px 0;
	border-style: solid;
	border-width: 2px 2px 0 2px;
	border-color: var(--border-color-light) var(--border-color-dark) transparent var(--border-color-light);
	border-radius: 0px;
	box-shadow: inset 1px 1px 0 var(--bevel-highlight), inset -1px 0 0 var(--border-color-medium);
	cursor: pointer;
	white-space: nowrap;
	flex-shrink: 0;

	&:focus-visible {
		outline: var(--button-focus-outline);
		outline-offset: var(--button-focus-outline-offset);
	}

	&.is-active {
		font-weight: var(--font-weight-bold);
		padding-top: 7px;
		padding-bottom: 6px;
		margin-top: -2px;
		margin-bottom: -2px;
		z-index: 3;
	}
}

.os-tabs__nav-btn {
	appearance: none;
	background: var(--button-bg-default);
	color: var(--button-text-default);
	font-family: var(--font-family);
	font-size: var(--font-size-xs);
	font-weight: var(--font-weight-bold);
	width: 20px;
	height: 22px;
	margin: 0 2px 2px 0;
	border-style: var(--button-border-style);
	border-width: var(--button-border-width);
	border-color: var(--button-border-color);
	box-shadow: var(--button-shadow);
	cursor: pointer;
	flex-shrink: 0;

	&:active {
		border-color: var(--button-active-border-color);
		box-shadow: var(--button-active-shadow);
		transform: var(--button-active-transform);
	}
}

.os-tabs__pane {
	position: relative;
	z-index: 1;
	background: var(--panel-bg-default);
	color: var(--font-color-primary);
	padding: var(--gap-md);
	border-style: var(--panel-border-style);
	border-width: var(--panel-border-width);
	border-color: var(--panel-border-color);
	box-shadow: var(--button-shadow);
	min-width: 0;
}
</style>
