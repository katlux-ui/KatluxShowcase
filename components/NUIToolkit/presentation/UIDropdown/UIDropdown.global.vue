<template lang="pug">
	.UIDropdown(v-if="open" v-click-outside="clickoutside")
		UIPanel.UIDropdown-container(:class="{'fullWidth': fullWidth}")
			slot

</template>
<script lang="ts" setup>
	const props = defineProps({
		isOpen: {
			type: Boolean,
			default: false,
		},
		fullWidth: {
			type: Boolean,
			default: false,
		},
	})
	const emit = defineEmits<{
		(e: 'update:isOpen', value: boolean): void
	}>()

	const clickoutside = () => {
		open.value = false
		emit('update:isOpen', open.value)
	}
	const open = ref(false)
	watch(
		() => props.isOpen,
		(newValue) => {
			open.value = newValue
		}
	)
	onMounted(() => {
		open.value = props.isOpen
	})
</script>
<style lang="scss">
	.UIDropdown {
		position: relative;
		.UIPanel {
			position: absolute;
			max-width: 100%;
			left: 0px;
			top: $component-gap;
			z-index: 2;
			&.fullWidth {
				//width: 100%;
				width: unset;
				max-width: unset;
			}
		}
	}
</style>
