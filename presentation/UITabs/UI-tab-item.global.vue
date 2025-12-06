<template lang="pug">
	.UITab-item(v-if="isOpen")
		slot
</template>
<script lang="ts" setup>
	import { inject, ref, onMounted, computed, watch, nextTick } from 'vue'
	const props = defineProps<{
		title: string
		isOpen?: boolean
	}>()
	const register = inject<(item: any) => number>('tabRegister')
	const toggle = inject<(index: number) => void>('tabToggle')
	const isOpenFn = inject<(index: number) => boolean>('tabIsOpen')
	const index = ref<number>(-1)

	if (register) {
		index.value = register(props)
		// If isOpen prop is true, open this item after registration
		if (props.isOpen && toggle && index.value !== -1) {
			if (!isOpenFn || !isOpenFn(index.value)) {
				toggle(index.value)
			}
		}
	}

	const isOpen = computed(() => {
		if (index.value === -1 || !isOpenFn) return !!props.isOpen
		return isOpenFn(index.value)
	})
	function toggleTab() {
		if (toggle && index.value !== -1) {
			toggle(index.value)
		}
	}
</script>
<style lang="scss">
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
