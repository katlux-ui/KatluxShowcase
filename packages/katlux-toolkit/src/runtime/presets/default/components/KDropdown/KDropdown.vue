<template lang="pug">
Teleport(to="body")
	.KDropdown(v-if="open" v-click-outside="clickoutside" :style="dialogStyle" v-bind="$attrs")
		KPanel.KDropdown-container(:class="{'fullWidth': fullWidth}")
			slot
</template>

<script lang="ts" setup>
import { computed } from 'vue'

defineOptions({
	inheritAttrs: false
})

const props = defineProps<{
	open: boolean
	fullWidth: boolean
	anchorEl?: HTMLElement
	dropdownRect: { top: number, left: number, width: number }
	clickoutside: () => void
}>()

const dialogStyle = computed(() => ({
	position: 'absolute',
	top: `${props.dropdownRect.top}px`,
	left: `${props.dropdownRect.left}px`,
	width: props.fullWidth ? `${props.dropdownRect.width}px` : 'fit-content',
	zIndex: 1000
}))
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
