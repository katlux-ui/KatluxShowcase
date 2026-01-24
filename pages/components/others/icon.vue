<template lang="pug">

	// Example usages of UIIcon

	UIIcon(iconname="close" width=30 height=30).colorRed
	UIIcon(iconname="search" width=30 height=30).hover
	UIIcon(iconname="chevron" width=30 height=30)
	UIIcon(iconname="chevron" width=30 height=30 rotate="45")
	UIIcon(iconname="calendar" width="32" height="32").calendar-blue-pink
</template>

<script lang="ts" setup>
	import _UIIcon from '@/components/NUIToolkit/components/others/UIIcon/UIIcon.global.vue'
	// Register UIIcon for use in the template
</script>

<style lang="scss">
	.colorRed {
		color: #ff0000;
	}
	.hover {
		cursor: pointer;
		color: var(--primary-300);
		&:hover {
			color: var(--primary-700);
		}
	}
	.calendar-blue-pink {
		color: var(--primary-700);
		--icon-secondary: var(--primary-900);
	}
</style>
