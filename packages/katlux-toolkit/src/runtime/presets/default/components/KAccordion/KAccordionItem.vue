<template lang="pug">
.accordion-item(:class="{'isOpen': isOpen}")
	KGrid.accordion-item__header(
		align="center"
		justify="space-between"
		noGap
		@click="toggleAccordion"
		@keydown.enter.prevent="toggleAccordion"
		@keydown.space.prevent="toggleAccordion"
		role="button"
		:aria-expanded="isOpen"
		tabindex="0"
	)
		.accordion-item__title {{title}}
		KIcon.accordion-item__chevron(iconname="chevron", :class="{'open': isOpen}")
	.accordion-item__content(:class="{'open': isOpen}")
		slot
</template>

<script lang="ts" setup>
const props = defineProps<{
	title: string
	isOpen: boolean
	toggleAccordion: () => void
}>()
</script>

<style lang="scss" scoped>
.accordion-item {
	width: 100%;
	min-width: 0;
	box-sizing: border-box;
	overflow: hidden;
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
		width: 100%;
		box-sizing: border-box;
		overflow: hidden;
		&.open {
			border-bottom: var(--box-border);
		}
		.isOpen & {
			display: block;
		}
	}
}
</style>
