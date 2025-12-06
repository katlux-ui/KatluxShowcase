<template lang="pug">
  span.UIIcon(:style="{ width: widthPx, height: heightPx }")
    component(
		v-if="iconComponent"
		:is="iconComponent"
		:style="{ transform: rotate ? `rotate(${rotate}deg)` : undefined }"
    )
</template>

<script lang="ts" setup>
	import { computed } from 'vue'

	// Automatically import all SVGs in the svg folder
	const modules = import.meta.glob('../../assets/svg/*.svg', { eager: true })

	// Build the icon map: { iconname: component }
	const iconMap: Record<string, any> = {}
	for (const path in modules) {
		const match = path.match(/([^/]+)\.svg$/)
		if (match) {
			iconMap[match[1]] = (modules[path] as any).default
		}
	}

	const props = defineProps({
		iconname: {
			type: String,
			required: true,
		},
		width: {
			type: [Number, String],
			default: undefined,
		},
		height: {
			type: [Number, String],
			default: 12,
		},
		rotate: {
			type: [Number, String],
			default: 0,
		},
	})

	const widthPx = computed(() =>
		typeof props.width === 'number' || typeof props.width === 'string'
			? `${props.width}px`
			: props.width
	)
	const heightPx = computed(() =>
		typeof props.height === 'number' || typeof props.height === 'string'
			? `${props.height}px`
			: props.height
			? props.height
			: '12px'
	)

	const iconComponent = computed(() => iconMap[props.iconname] || null)
</script>

<style lang="scss">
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
