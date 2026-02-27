<template lang="pug">
label.KRadiobox
	input(type="radio" v-model="model" :disabled="disabled" :value="value")
	.icon-container
		KIcon.icon(iconname="check")
	span
		slot
</template>

<script lang="ts" setup>
defineProps<{
	model: any
	label?: string
	value?: string
	disabled?: boolean
}>()

const model = defineModel()
</script>

<style lang="scss" scoped>
.KRadiobox {
	display: flex;
	gap: 5px;
	input {
		display: none;
	}
	.icon-container {
		border: var(--input-border);
		width: var(--box-padding);
		height: var(--box-padding);
		text-align: center;
		line-height: var(--box-padding);
		border-radius: var(--input-border-radius);
		background-color: var(--checkbox-bg);
	}
	.icon {
		display: none;
	}
	:checked + .icon-container > .icon {
		display: block;
	}
}
</style>
