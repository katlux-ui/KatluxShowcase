<template lang="pug">
.KContextMenu-source(ref="sourceElementRef")
	Teleport(v-if="open && teleportTarget" :to="teleportTarget")
		.KContextMenu-teleported
			.KContextMenu(
				ref="internalMenuRef"
				v-click-outside="clickoutside"
				:style="menuStyle"
				v-bind="$attrs"
			)
				KPanel.KContextMenu-container(:style="containerStyle")
					slot(:close="clickoutside")
</template>

<script lang="ts" setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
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

const handleKeydown = (e: KeyboardEvent) => {
	if (e.key === 'Escape' && props.open) {
		props.clickoutside()
	}
}

watch(() => props.open, (isOpen) => {
	if (typeof window !== 'undefined') {
		if (isOpen) {
			window.addEventListener('keydown', handleKeydown)
		} else {
			window.removeEventListener('keydown', handleKeydown)
		}
	}
}, { immediate: true })

onBeforeUnmount(() => {
	if (typeof window !== 'undefined') {
		window.removeEventListener('keydown', handleKeydown)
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

