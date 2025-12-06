<template lang="pug">
	label.UIRadiobox
		input(type="radio" v-model="model" :disabled="disabled" :value)
		.icon-container
			UIIcon.icon(iconname="check")
		span
			slot
</template>
<script lang="ts" setup>
	const props = defineProps({
		label: {
			type: String,
		},
		value: {
			type: String,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	})

	const model = defineModel()
</script>
<style lang="scss">
	.UIRadiobox {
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
		}
		.icon {
			display: none;
		}
		:checked + .icon-container > .icon {
			display: block;
		}
	}
</style>
