<template lang="pug">

	// Example usages of UIIcon

	UIIcon(iconname="close" width=30, height=30).colorRed
	UIIcon(iconname="search" width=30, height=30).colorRed
	UIIcon(iconname="chevron" width=30, height=30).colorRed
</template>

<script lang="ts" setup>
	import _UIIcon from '@/components/UIToolkit/others/UIIcon/UIIcon.global.vue'
	// Register UIIcon for use in the template
</script>

<style lang="scss">
	.colorRed {
		color: #ff0000;
	}
</style>
