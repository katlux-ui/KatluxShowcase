<template lang="pug">
.KTooltip-wrapper(
	ref="internalWrapperRef"
	@mouseenter="showTooltip"
	@mouseleave="hideTooltip"
	@focusin="showTooltip"
	@focusout="hideTooltip"
)
	slot
	Teleport(v-if="isMounted && visible" to="body")
		.KTooltip(
			:style="tooltipStyle"
			:class="[position]"
		)
			slot(name="content")
				span {{ text }}
</template>

<script lang="ts" setup>
import { ref, onMounted, watch } from 'vue'

const props = defineProps<{
	visible: boolean
	tooltipStyle: Record<string, string>
	showTooltip: () => void
	hideTooltip: () => void
	text: string
	position: 'top' | 'bottom' | 'left' | 'right'
	disabled: boolean
}>()

const emit = defineEmits(['registerWrapperRef'])

const internalWrapperRef = ref<HTMLElement | null>(null)
const isMounted = ref(false)

onMounted(() => {
	isMounted.value = true
})

watch(internalWrapperRef, (newVal) => {
	emit('registerWrapperRef', newVal)
}, { immediate: true })
</script>

<style lang="scss" scoped>
.KTooltip-wrapper {
	display: inline-block;
}

.KTooltip {
	background-color: var(--tooltip-bg, var(--button-bg-dark, #1f2937));
	color: var(--tooltip-color, var(--button-text-dark, #ffffff));
	padding: 6px 10px;
	border-radius: var(--tooltip-border-radius, var(--border-radius-sm, 4px));
	font-family: var(--tooltip-font-family, var(--font-family, sans-serif));
	font-size: var(--tooltip-font-size, var(--font-size-xs, 12px));
	line-height: 1.4;
	white-space: nowrap;
	box-shadow: var(--tooltip-shadow, var(--shadow-md, 0 4px 6px -1px rgba(0, 0, 0, 0.1)));
	max-width: 250px;
	pointer-events: none;
	opacity: 0;
	animation: tooltip-fade-in 0.15s ease-out forwards;

	@keyframes tooltip-fade-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
}
</style>
