<template lang="pug">
.KContextMenu-source(ref="sourceElementRef")
	Teleport(v-if="open && teleportTarget" :to="teleportTarget")
		.KContextMenu-teleported
			.KContextMenu(
				ref="internalMenuRef"
				v-click-outside="clickoutside"
				:style="{ top: `${menuRect.top}px`, left: `${menuRect.left}px`, position: 'fixed', zIndex: 2000 }"
				v-bind="$attrs"
			)
				KPanel.KContextMenu-container(:style="{ maxHeight: `${menuRect.maxHeight}px`, overflowY: 'auto' }")
					slot(:close="clickoutside")
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue'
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

watch(internalMenuRef, (newVal) => {
	emit('registerRef', newVal)
}, { immediate: true })

watch(sourceElementRef, (newVal) => {
	emit('registerSourceRef', newVal)
}, { immediate: true })
</script>

<style lang="scss" scoped>
.KContextMenu {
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
</style>
