<template lang="pug">
.KDropdown-source
	Teleport(v-if="isMounted && open && teleportTarget" :to="teleportTarget")
		.KDropdown-teleported
			.KDropdown(ref="dropdownEl" v-click-outside="{ handler: clickoutside, extraInside: anchorEl }" :style="dialogStyle" v-bind="$attrs")
				KPanel.KDropdown-container(:class="{'fullWidth': fullWidth}" :style="contentStyle")
					slot
</template>

<script lang="ts" setup>
import { computed, ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import type { DomTargetLike } from '#toolkit/utils/dom'

defineOptions({
	inheritAttrs: false
})

const props = defineProps<{
	open: boolean
	fullWidth: boolean
	anchorEl?: DomTargetLike
	dropdownRect: {
		top: number
		left: number
		right: number
		bottom: number
		width: number
		height: number
		maxHeight: number
		resolvedDirection: 'top' | 'bottom' | 'left' | 'right'
		resolvedAlign: 'left' | 'right' | 'top' | 'bottom'
	}
	clickoutside: () => void
	teleportTarget: string | null
	isInModal: boolean
	align?: string
	direction?: string
	updatePosition?: () => void
}>()

defineEmits<{
	(e: 'update:isOpen', value: boolean): void
}>()

const isMounted = ref(false)
const dropdownEl = ref<Element | null>(null)
let resizeObserver: ResizeObserver | null = null

defineExpose({
	dropdownEl
})

onMounted(() => {
	isMounted.value = true
})

const handleKeydown = (e: KeyboardEvent) => {
	if (e.key === 'Escape' && props.open) {
		props.clickoutside()
	}
}

watch(() => props.open, (isOpen) => {
	if (typeof window !== 'undefined') {
		if (isOpen) {
			window.addEventListener('keydown', handleKeydown)
			nextTick(() => {
				if (dropdownEl.value && typeof ResizeObserver !== 'undefined') {
					if (resizeObserver) resizeObserver.disconnect()
					resizeObserver = new ResizeObserver(() => {
						props.updatePosition?.()
					})
					resizeObserver.observe(dropdownEl.value)
				}
			})
		} else {
			window.removeEventListener('keydown', handleKeydown)
			if (resizeObserver) {
				resizeObserver.disconnect()
				resizeObserver = null
			}
		}
	}
}, { immediate: true })

onBeforeUnmount(() => {
	if (typeof window !== 'undefined') {
		window.removeEventListener('keydown', handleKeydown)
	}
	if (resizeObserver) {
		resizeObserver.disconnect()
		resizeObserver = null
	}
})

const dialogStyle = computed(() => {
	const { top, left, right, bottom, width, resolvedDirection, resolvedAlign } = props.dropdownRect
	const style: Record<string, string> = {
		position: 'fixed',
		zIndex: '2000',
		width: 'fit-content',
		minWidth: props.fullWidth ? `${width}px` : 'auto',
	}

	if (resolvedDirection === 'bottom') {
		style.top = `${top}px`
		if (resolvedAlign === 'right') {
			style.right = `${right}px`
		} else {
			style.left = `${left}px`
		}
	} else if (resolvedDirection === 'top') {
		style.bottom = `${bottom}px`
		if (resolvedAlign === 'right') {
			style.right = `${right}px`
		} else {
			style.left = `${left}px`
		}
	} else if (resolvedDirection === 'right') {
		style.left = `${left + width}px`
		if (resolvedAlign === 'bottom') {
			style.bottom = `${bottom}px`
		} else {
			style.top = `${top - props.dropdownRect.height}px`
		}
	} else if (resolvedDirection === 'left') {
		style.right = `${right + width}px`
		if (resolvedAlign === 'bottom') {
			style.bottom = `${bottom}px`
		} else {
			style.top = `${top - props.dropdownRect.height}px`
		}
	}

	return style
})

// Applied to the KPanel content so the dropdown list can scroll inside
const contentStyle = computed(() => ({
	maxHeight: `${props.dropdownRect.maxHeight}px`,
	overflow: 'hidden',
	display: 'flex',
	flexDirection: 'column',
}))
</script>

<style lang="scss" scoped>
.KDropdown-teleported {
	pointer-events: auto;
}

.KDropdown {
	.KPanel {
		width: auto !important;
		max-width: 100vw;
		box-shadow: var(--shadow-xl);
		overflow: hidden;
		background-color: var(--panel-bg-default);
		color: var(--font-color-primary);
		:deep(.KPanel--content) {
			padding: var(--component-gap);
			background-color: var(--panel-bg-default);
			color: var(--font-color-primary);
			display: flex;
			flex-direction: column;
			min-height: 0;
			flex: 1;
		}
	}
}
</style>
