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
	dropdownRect: { top: number, left: number, width: number }
	clickoutside: () => void
	teleportTarget: string | null
	isInModal: boolean
}>()

const isMounted = ref(false)
onMounted(() => {
	isMounted.value = true
})

const dialogStyle = computed(() => ({
	position: 'absolute',
	top: `${props.dropdownRect.top}px`,
	left: `${props.dropdownRect.left}px`,
	width: props.fullWidth ? `${props.dropdownRect.width}px` : 'fit-content',
	zIndex: 2000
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
