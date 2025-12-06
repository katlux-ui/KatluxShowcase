<template lang="pug">
	.accordion-item(:class="{'isOpen': isOpen}")
		UIGrid.accordion-item__header(align="center" justify="space-between" noGap @click="toggleAccordion")
			.accordion-item__title {{title}}
			UIIcon.accordion-item__chevron(iconname="chevron", :class="{'open': isOpen}")
		.accordion-item__content(:class="{'open': isOpen}")
			slot
</template>
<script lang="ts" setup>
	import { inject, ref, onMounted, computed, watch, nextTick } from 'vue'
	const props = defineProps<{
		title: string
		isOpen?: boolean
	}>()
	const register = inject<(item: any) => number>('accordionRegister')
	const toggle = inject<(index: number) => void>('accordionToggle')
	const isOpenFn = inject<(index: number) => boolean>('accordionIsOpen')
	const index = ref<number>(-1)

	onMounted(() => {
		if (register) {
			index.value = register({})
			// If isOpen prop is true, open this item after registration
			if (props.isOpen && toggle && index.value !== -1) {
				nextTick(() => {
					if (!isOpenFn || !isOpenFn(index.value)) {
						toggle(index.value)
					}
				})
			}
		}
	})

	// Watch for changes to isOpen prop and sync with accordion state
	watch(
		() => props.isOpen,
		(shouldBeOpen) => {
			if (index.value !== -1 && toggle && isOpenFn) {
				const currentlyOpen = isOpenFn(index.value)
				if (shouldBeOpen && !currentlyOpen) {
					toggle(index.value)
				} else if (!shouldBeOpen && currentlyOpen) {
					toggle(index.value)
				}
			}
		}
	)

	const isOpen = computed(() => {
		if (index.value === -1 || !isOpenFn) return !!props.isOpen
		return isOpenFn(index.value)
	})
	function toggleAccordion() {
		if (toggle && index.value !== -1) {
			toggle(index.value)
		}
	}
</script>
<style lang="scss">
	.accordion-item {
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
