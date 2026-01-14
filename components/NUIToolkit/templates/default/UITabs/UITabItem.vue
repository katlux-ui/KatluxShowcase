<template lang="pug">
.UITab-item(v-if="isOpen")
	slot
</template>

<script lang="ts" setup>
const props = defineProps<{
	title: string
	isOpen: boolean
	toggleTab: () => void
}>()
</script>

<style lang="scss" scoped>
.UITab-item {
	&__header {
		padding: $component-gap;
		background-color: $background-color-medium;
		cursor: pointer;
		border-radius: $box-border-radius;

		.isOpen & {
			border-bottom-left-radius: 0;
			border-bottom-right-radius: 0;
		}
	}
	&__title {
		flex-grow: 1;
	}
	&__chevron {
		transform: rotate(90deg);
		transition: transform 0.3s ease-in-out;
		&.open {
			transform: rotate(270deg);
		}
	}
	&__content {
		display: none;
		padding-top: $box-padding;
		padding-bottom: $box-padding;
		&.open {
			border-bottom: $box-border;
		}
		.isOpen & {
			display: block;
		}
	}
}
</style>
