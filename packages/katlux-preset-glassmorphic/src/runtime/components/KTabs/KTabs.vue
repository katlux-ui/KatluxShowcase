<template lang="pug">
.glass-tabs
	.glass-tabs__bar(role="tablist" :aria-label="t('Tab Navigation')")
		button.glass-tabs__nav-btn(
			v-if="hasOverflow"
			type="button"
			@click="scroll(-1)"
			:aria-label="t('Scroll left')"
		) &lt;
		.glass-tabs__scroll(ref="scrollArea")
			button.glass-tabs__pill(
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
		button.glass-tabs__nav-btn(
			v-if="hasOverflow"
			type="button"
			@click="scroll(1)"
			:aria-label="t('Scroll right')"
		) &gt;
	.glass-tabs__content
		slot
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import type { GlassmorphicKTabsProps } from '../../../../types'

const { t } = useKatluxI18n()

const props = defineProps<GlassmorphicKTabsProps>()

const scrollArea = ref<HTMLElement | null>(null)
const hasOverflow = ref(false)
let resizeObserver: ResizeObserver | null = null

const focusTab = (index: number) => {
	if (!scrollArea.value) return
	const buttons = scrollArea.value.querySelectorAll<HTMLElement>('.glass-tabs__pill')
	const targetBtn = buttons[index]
	if (targetBtn) {
		targetBtn.focus()
		targetBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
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
	scrollArea.value?.scrollBy({ left: 200 * direction, behavior: 'smooth' })
}
</script>

<style lang="scss" scoped>
.glass-tabs {
	display: flex;
	flex-direction: column;
	gap: var(--gap-md);
	max-width: 100%;
	min-width: 0;
}

.glass-tabs__bar {
	display: inline-flex;
	align-items: center;
	align-self: flex-start;
	max-width: 100%;
	padding: 6px;
	gap: 4px;
	border-radius: var(--border-radius-full);
	background: color-mix(in srgb, var(--panel-bg-default), transparent calc((1 - var(--panel-bg-opacity)) * 100%));
	backdrop-filter: var(--panel-backdrop-filter, blur(var(--panel-blur)));
	border: 1px solid var(--border-color-light);
	box-shadow: var(--shadow-md);
	box-sizing: border-box;
}

.glass-tabs__scroll {
	display: flex;
	align-items: center;
	gap: 4px;
	flex: 1 1 auto;
	min-width: 0;
	overflow-x: auto;
	scroll-behavior: smooth;
	-ms-overflow-style: none;
	scrollbar-width: none;

	&::-webkit-scrollbar {
		display: none;
	}
}

.glass-tabs__pill {
	appearance: none;
	border: 1px solid transparent;
	background: transparent;
	color: var(--font-color-secondary);
	font-family: var(--font-family);
	font-size: var(--font-size-sm);
	font-weight: var(--font-weight-medium);
	padding: 8px 18px;
	border-radius: var(--border-radius-full);
	cursor: pointer;
	white-space: nowrap;
	flex-shrink: 0;
	transition: all var(--transition-fast);

	&:hover {
		color: var(--font-color-primary);
		background: var(--neutral-200);
	}

	&:focus-visible {
		outline: 2px solid var(--primary-500);
		outline-offset: 2px;
	}

	&.is-active {
		color: var(--button-text-primary);
		background: var(--button-bg-primary);
		border-color: var(--border-color-light);
		box-shadow: var(--shadow-sm);
	}
}

.glass-tabs__nav-btn {
	appearance: none;
	border: 1px solid var(--border-color-light);
	background: var(--neutral-100);
	color: var(--font-color-primary);
	width: 28px;
	height: 28px;
	border-radius: var(--border-radius-full);
	display: inline-flex;
	align-items: center;
	justify-content: center;
	cursor: pointer;
	flex-shrink: 0;
}

.glass-tabs__content {
	padding: var(--gap-md);
	border-radius: var(--border-radius-lg);
	background: color-mix(in srgb, var(--panel-bg-default), transparent calc((1 - var(--panel-bg-opacity)) * 100%));
	backdrop-filter: var(--panel-backdrop-filter, blur(var(--panel-blur)));
	border: 1px solid var(--border-color-light);
	box-shadow: var(--shadow-md);
	min-width: 0;
}
</style>
