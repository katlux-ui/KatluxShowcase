<template lang="pug">

	// Example usages of KIcon

	KIcon(iconname="close" width=30 height=30).colorRed
	KIcon(iconname="search" width=30 height=30).hover
	KIcon(iconname="chevron" width=30 height=30)
	KIcon(iconname="chevron" width=30 height=30 rotate="45")
	KIcon(iconname="calendar" width="32" height="32").calendar-blue-pink
</template>

<script lang="ts" setup>
	import _UIIcon from '@katlux/toolkit/components/KIcon/KIcon.global.vue'
	// Register KIcon for use in the template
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
