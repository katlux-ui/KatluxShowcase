<template lang="pug">
.KContextMenu-source(ref="sourceElementRef")
	Teleport(v-if="open && teleportTarget" :to="teleportTarget")
		.KContextMenu-teleported
			.KContextMenu(
				ref="internalMenuRef"
				v-click-outside="clickoutside"
				:style="menuStyle"
				role="menu"
				aria-orientation="vertical"
				tabindex="-1"
				@keydown="handleKeydown"
				v-bind="$attrs"
			)
				KPanel.KContextMenu-container(:style="containerStyle")
					slot(:close="clickoutside")
</template>

<script lang="ts" setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import KPanel from '../KPanel/KPanel.vue'

defineOptions({
	inheritAttrs: false
})

const props = defineProps<{
	open: boolean
	menuRect: { top: number, left: number, maxHeight: number }
	clickoutside: () => void
	teleportTarget: string | null
	isInModal: boolean
}>()

const emit = defineEmits(['update:isOpen', 'registerRef', 'registerSourceRef'])

const internalMenuRef = ref<HTMLElement | null>(null)
const sourceElementRef = ref<HTMLElement | null>(null)

const menuStyle = computed(() => ({
	top: `${props.menuRect.top}px`,
	left: `${props.menuRect.left}px`
}))

const containerStyle = computed(() => ({
	maxHeight: `${props.menuRect.maxHeight}px`
}))

const getFocusableItems = (): HTMLElement[] => {
	if (!internalMenuRef.value) return []
	return Array.from(
		internalMenuRef.value.querySelectorAll<HTMLElement>(
			'a[href], button:not([disabled]), [role="menuitem"], [tabindex]:not([tabindex="-1"])'
		)
	).filter(el => el.offsetParent !== null)
}

const handleKeydown = (e: KeyboardEvent) => {
	if (!props.open) return

	if (e.key === 'Escape') {
		e.preventDefault()
		e.stopPropagation()
		props.clickoutside()
		return
	}

	if (e.key === 'Tab') {
		e.stopPropagation()
		props.clickoutside()
		return
	}

	const items = getFocusableItems()
	if (items.length === 0) return

	const activeEl = typeof document !== 'undefined' ? (document.activeElement as HTMLElement) : null
	const currentIndex = activeEl ? items.indexOf(activeEl) : -1

	switch (e.key) {
		case 'ArrowDown': {
			e.preventDefault()
			e.stopPropagation()
			const nextIndex = currentIndex < items.length - 1 ? currentIndex + 1 : 0
			items[nextIndex]?.focus()
			break
		}
		case 'ArrowUp': {
			e.preventDefault()
			e.stopPropagation()
			const prevIndex = currentIndex > 0 ? currentIndex - 1 : items.length - 1
			items[prevIndex]?.focus()
			break
		}
		case 'Home': {
			e.preventDefault()
			e.stopPropagation()
			items[0]?.focus()
			break
		}
		case 'End': {
			e.preventDefault()
			e.stopPropagation()
			items[items.length - 1]?.focus()
			break
		}
		case ' ': {
			if (activeEl && activeEl.tagName === 'A') {
				e.preventDefault()
				e.stopPropagation()
				activeEl.click()
			}
			break
		}
	}
}

const handleWindowKeydown = (e: KeyboardEvent) => {
	if (e.key === 'Escape' && props.open) {
		e.preventDefault()
		props.clickoutside()
	}
}

watch(() => props.open, (isOpen) => {
	if (typeof window !== 'undefined') {
		if (isOpen) {
			window.addEventListener('keydown', handleWindowKeydown)
			nextTick(() => {
				const items = getFocusableItems()
				if (items.length > 0) {
					items[0].focus()
				} else if (internalMenuRef.value) {
					internalMenuRef.value.focus()
				}
			})
		} else {
			window.removeEventListener('keydown', handleWindowKeydown)
		}
	}
}, { immediate: true })

onMounted(() => {
	if (sourceElementRef.value) {
		emit('registerSourceRef', sourceElementRef.value)
	}
})

onBeforeUnmount(() => {
	if (typeof window !== 'undefined') {
		window.removeEventListener('keydown', handleWindowKeydown)
	}
})

watch(internalMenuRef, (newVal) => {
	emit('registerRef', newVal)
}, { immediate: true })

watch(sourceElementRef, (newVal) => {
	emit('registerSourceRef', newVal)
}, { immediate: true })
</script>

<style lang="scss" scoped>
.KContextMenu-teleported {
	pointer-events: auto;
}

.KContextMenu {
	position: fixed;
	z-index: 2000;
	width: fit-content;

	.KPanel {
		width: auto !important;
		max-width: 100vw;
		box-shadow: var(--shadow-xl);
		overflow: hidden;
		:deep {
			.KPanel--content {
				padding: var(--component-gap);
				overflow-y: auto;
			}
		}
	}
}

.KContextMenu-container {
	overflow-y: auto;
}
</style>

