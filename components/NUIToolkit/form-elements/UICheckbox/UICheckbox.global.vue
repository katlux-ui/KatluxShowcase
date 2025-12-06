<template lang="pug">
	label.UICheckbox
		input(type="checkbox" v-model="model" :value="props.value" :disabled="disabled")
		.icon-container
			UIIcon.icon(iconname="check")
		span
			slot
</template>
<script lang="ts" setup>
	interface Props {
		disabled?: boolean
		value?: any
	}
	const props = withDefaults(defineProps<Props>(), {})
	const model = defineModel()
</script>
<style lang="scss">
	.UICheckbox {
		display: flex;
		gap: 5px;
		input {
			display: none;
		}
		.icon-container {
			border: $input-border;
			width: $box-padding;
			height: $box-padding;
			text-align: center;
			line-height: $box-padding;
			border-radius: $input-border-radius;
			background-color: $checkbox-bg;
			display: flex;
			align-items: center;
			justify-content: center;
		}
		.icon {
			display: none;
		}
		:checked + .icon-container > .icon {
			display: block;
		}
	}
</style>
