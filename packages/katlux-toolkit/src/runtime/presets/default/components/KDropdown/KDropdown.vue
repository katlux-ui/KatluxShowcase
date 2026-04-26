<template lang="pug">
.KDropdown-source
	Teleport(v-if="isMounted && open && teleportTarget" :to="teleportTarget")
		.KDropdown-teleported
			.KDropdown(v-click-outside="{ handler: clickoutside, extraInside: anchorEl }" :style="dialogStyle" v-bind="$attrs")
				KPanel.KDropdown-container(:class="{'fullWidth': fullWidth}")
					slot
</template>

<script lang="ts" setup>
import { computed, ref, onMounted } from 'vue'

defineOptions({
	inheritAttrs: false
})

const props = defineProps<{
	open: boolean
	fullWidth: boolean
	anchorEl?: HTMLElement
	dropdownRect: { top: number, left: number, right: number, width: number }
	clickoutside: () => void
	teleportTarget: string | null
	isInModal: boolean
	align?: 'left' | 'right'
}>()

const isMounted = ref(false)
onMounted(() => {
	isMounted.value = true
})

const dialogStyle = computed(() => {
	const style: any = {
		position: 'absolute',
		top: `${props.dropdownRect.top}px`,
		width: props.fullWidth ? 'fit-content' : 'fit-content',
		minWidth: props.fullWidth ? `${props.dropdownRect.width}px` : 'auto',
		zIndex: 2000
	}

	if (props.align === 'right') {
		style.right = `${props.dropdownRect.right}px`
	} else {
		style.left = `${props.dropdownRect.left}px`
	}

	return style
})
</script>

<style lang="scss" scoped>
.KDropdown {
	.KPanel {
		width: auto !important;
		max-width: 100vw;
		box-shadow: var(--shadow-xl);
		:deep {
			.KPanel--content {
				padding: var(--component-gap);
			}
		}
	}
}
</style>
