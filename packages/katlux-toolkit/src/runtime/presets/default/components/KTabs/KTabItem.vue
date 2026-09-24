<template lang="pug">
.KTab-item(v-show="isOpen" role="tabpanel" :aria-hidden="!isOpen")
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
.KTab-item {
	&__header {
		padding: var(--component-gap);
		background-color: var(--background-color-medium);
		cursor: pointer;
		border-radius: var(--box-border-radius);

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
		padding-top: var(--box-padding);
		padding-bottom: var(--box-padding);
		&.open {
			border-bottom: var(--box-border);
		}
		.isOpen & {
			display: block;
		}
	}
}
</style>
