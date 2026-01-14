<template lang="pug">
span.UIIcon(:style="{ width: widthPx, height: heightPx }")
	component(
		v-if="iconComponent"
		:is="iconComponent"
		:style="{ transform: rotate ? `rotate(${rotate}deg)` : undefined }"
	)
</template>

<script lang="ts" setup>
const props = defineProps<{
	widthPx?: string
	heightPx?: string
	iconComponent: any
	rotate: number | string
}>()
</script>

<style lang="scss" scoped>
.UIIcon {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	line-height: 0;
	vertical-align: middle;
	svg {
		height: 100%;
	}
}
</style>
