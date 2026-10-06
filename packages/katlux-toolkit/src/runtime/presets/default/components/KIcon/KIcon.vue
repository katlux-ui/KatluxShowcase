<template lang="pug">
span.KIcon(
	v-if="sanitizedIcon"
	:style="iconStyle"
	v-html="sanitizedIcon"
)
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { sanitizeHtml } from '../../../../utils/sanitize'

const props = defineProps<{
	widthPx?: string
	heightPx?: string
	iconComponent: string | null
	rotate: number | string
}>()

const sanitizedIcon = computed(() => sanitizeHtml(props.iconComponent))

const iconStyle = computed(() => ({
	width: props.widthPx,
	height: props.heightPx,
	transform: props.rotate ? `rotate(${props.rotate}deg)` : undefined
}))
</script>

<style lang="scss" scoped>
.KIcon {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	line-height: 0;
	vertical-align: middle;
	
	:deep(svg) {
		width: 100%;
		height: 100%;
	}
}
</style>
