<template lang="pug">
.KTab
	KPanel
		template(#header)
			.k-tabs-nav(role="tablist" :aria-label="t('Tab Navigation')")
				KButton.k-tabs-nav-btn(v-if="hasOverflow" @click="scroll(-1)" size="small" :aria-label="t('Scroll left')") &lt;
				.k-tabs-scroll-area(ref="scrollArea")
					KGrid(direction="row" wrap="nowrap")
						KButton.k-tab-btn(
							v-for="(item, index) of items"
							:key="index"
							@click="toggleItem(index)"
							@keydown="handleTabKeyDown($event, index)"
							size="small"
							:type="isOpen(index) ? 'primary' : 'default'"
							:class="{ 'is-active': isOpen(index) }"
							role="tab"
							:aria-selected="isOpen(index)"
							:tabindex="isOpen(index) ? 0 : -1"
						) {{item.title}}
				KButton.k-tabs-nav-btn(v-if="hasOverflow" @click="scroll(1)" size="small" :aria-label="t('Scroll right')") &gt;
		slot
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import type { IKTabRegisteredItem } from '#toolkit/components/KTabs/KTabs.logic'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const { t } = useKatluxI18n()

const props = defineProps<{
	items: IKTabRegisteredItem[]
	toggleItem: (index: number) => void
	isOpen: (index: number) => boolean
	onTabKeyDown?: (e: KeyboardEvent, index: number) => number | undefined
}>()

const scrollArea = ref<HTMLElement | null>(null)
const hasOverflow = ref(false)
let resizeObserver: ResizeObserver | null = null

const focusTab = (index: number) => {
	if (!scrollArea.value) return
	const buttons = scrollArea.value.querySelectorAll<HTMLElement>('.k-tab-btn')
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
	if (!scrollArea.value) return
	const el = scrollArea.value
	// Compare the inner KGrid's natural width vs the scroll area's offset width.
	// Using offsetWidth (not clientWidth) avoids being affected by the scroll area itself.
	const inner = el.firstElementChild as HTMLElement | null
	if (inner) {
		hasOverflow.value = inner.scrollWidth > el.offsetWidth + 1
	}
}

onMounted(() => {
	nextTick(() => checkOverflow())
	resizeObserver = new ResizeObserver(() => checkOverflow())
	if (scrollArea.value) {
		// Only observe the scroll area container — NOT the inner KGrid.
		// Observing the inner KGrid would cause a feedback loop when nav buttons
		// appear/disappear, since that changes the scroll area's clientWidth,
		// which triggers another resize event, which flips hasOverflow again.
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
.KTab {
	max-width: 100%;
	min-width: 0;
}

:deep(.KPanel--header) {
	overflow: hidden;
	min-width: 0;
}

.k-tabs-nav {
	display: flex;
	align-items: center;
	min-width: 0;
	overflow: hidden;
}

.k-tabs-scroll-area {
	flex: 1 1 0px;
	overflow-x: auto;
	min-width: 0;
	max-width: 100%;
	scroll-snap-type: x mandatory;
	scroll-behavior: smooth;

	/* Hide scrollbar */
	-ms-overflow-style: none;
	scrollbar-width: none;
	&::-webkit-scrollbar {
		display: none;
	}
}

.k-tab-btn {
	scroll-snap-align: center;
	flex-shrink: 0;
}

.k-tabs-nav-btn {
	flex-shrink: 0;
	margin: 0 8px;
}
</style>
