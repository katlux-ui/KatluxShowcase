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
				@click.capture="handleMenuClick"
				v-bind="$attrs"
			)
				KPanel.KContextMenu-container(:style="containerStyle")
					slot(:close="closeMenuHandler")
</template>

<script lang="ts" setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import type { DomTargetLike } from '@katlux/toolkit/types'
import KPanel from '../KPanel/KPanel.vue'

defineOptions({
	inheritAttrs: false
})

const props = defineProps<{
	open: boolean
	menuRect: { top: number, left: number, maxHeight: number }
	clickoutside: () => void
	closeMenu?: () => void
	focusRequestId?: number
	teleportTarget: string | null
	isInModal: boolean
	onContextMenu?: (e: MouseEvent) => void
}>()

const emit = defineEmits<{
	(e: 'update:isOpen', value: boolean): void
	(e: 'registerRef' | 'registerSourceRef', el: DomTargetLike): void
}>()

const closeMenuHandler = () => {
	;(props.closeMenu ?? props.clickoutside)()
}

interface FocusableMenuNode extends Element {
	focus?: () => void
	click?: () => void
	offsetParent?: Element | null
	isConnected: boolean
}

const internalMenuRef = ref<FocusableMenuNode | null>(null)
const sourceElementRef = ref<Element | null>(null)
let previousActiveTarget: { focus?: () => void; isConnected?: boolean } | null = null

const handleMenuClick = (e: MouseEvent) => {
	const target = e.target as Element | null
	if (!target || typeof target.closest !== 'function' || !internalMenuRef.value) return
	const item = target.closest(
		'a, button, [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], .menu-link'
	)
	if (!item || !internalMenuRef.value.contains(item)) return
	if (
		item.hasAttribute('disabled') ||
		item.getAttribute('aria-disabled') === 'true' ||
		item.classList.contains('disabled')
	) {
		return
	}
	closeMenuHandler()
}

const menuStyle = computed(() => ({
	top: `${props.menuRect.top}px`,
	left: `${props.menuRect.left}px`
}))

const containerStyle = computed(() => ({
	maxHeight: `${props.menuRect.maxHeight}px`
}))

const getFocusableItems = (): FocusableMenuNode[] => {
	if (!internalMenuRef.value) return []
	return Array.from(
		internalMenuRef.value.querySelectorAll<FocusableMenuNode>(
			'a[href], button:not([disabled]), [role="menuitem"], [tabindex]:not([tabindex="-1"])'
		)
	).filter(el => el.offsetParent !== null)
}

const handleKeydown = (e: KeyboardEvent) => {
	if (!props.open) return

	if (e.key === 'Escape') {
		e.preventDefault()
		e.stopPropagation()
		closeMenuHandler()
		return
	}

	if (e.key === 'Tab') {
		e.stopPropagation()
		closeMenuHandler()
		return
	}

	const items = getFocusableItems()
	if (items.length === 0) return

	const activeEl = typeof document !== 'undefined' ? (document.activeElement as FocusableMenuNode | null) : null
	const currentIndex = activeEl ? items.indexOf(activeEl) : -1

	switch (e.key) {
		case 'ArrowDown': {
			e.preventDefault()
			e.stopPropagation()
			const nextIndex = currentIndex < items.length - 1 ? currentIndex + 1 : 0
			items[nextIndex]?.focus?.()
			break
		}
		case 'ArrowUp': {
			e.preventDefault()
			e.stopPropagation()
			const prevIndex = currentIndex > 0 ? currentIndex - 1 : items.length - 1
			items[prevIndex]?.focus?.()
			break
		}
		case 'Home': {
			e.preventDefault()
			e.stopPropagation()
			items[0]?.focus?.()
			break
		}
		case 'End': {
			e.preventDefault()
			e.stopPropagation()
			items[items.length - 1]?.focus?.()
			break
		}
		case ' ': {
			if (activeEl && activeEl.tagName === 'A') {
				e.preventDefault()
				e.stopPropagation()
				activeEl.click?.()
			}
			break
		}
	}
}

const handleWindowKeydown = (e: KeyboardEvent) => {
	if (e.key === 'Escape' && props.open) {
		e.preventDefault()
		closeMenuHandler()
	}
}

watch(() => props.focusRequestId, (reqId, prevReqId) => {
	if (reqId && reqId !== prevReqId && previousActiveTarget && previousActiveTarget.isConnected !== false) {
		previousActiveTarget.focus?.()
		previousActiveTarget = null
	}
})

watch(() => props.open, (isOpen) => {
	if (typeof window !== 'undefined') {
		if (isOpen) {
			const currentActive = document.activeElement as { focus?: () => void; isConnected?: boolean } | null
			previousActiveTarget = currentActive && typeof currentActive.focus === 'function' ? currentActive : null
			window.addEventListener('keydown', handleWindowKeydown)
			nextTick(() => {
				const items = getFocusableItems()
				if (items.length > 0) {
					items[0].focus?.()
				} else if (internalMenuRef.value) {
					internalMenuRef.value.focus?.()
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
		:deep(.KPanel--content) {
			padding: var(--component-gap);
			overflow-y: auto;
		}
	}
}

.KContextMenu-container {
	overflow-y: auto;
}
</style>

