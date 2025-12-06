<template lang="pug">
	UIGrid(align="center" noGap).UITextbox
		input(type="text" v-model="text" :placeholder="placeholder")
		UIIcon(v-if="showClearIcon()" @click="clear" iconname="close" width="12" height="12").closeIcon

</template>
<script lang="ts" setup>
	const props = defineProps<{
		modelValue: string
		placeholder: string
		showClear?: boolean
	}>()

	const emit = defineEmits<{
		(e: 'update:modelValue', value: string): void
	}>()

	const text = computed({
		get: () => props.modelValue,
		set: (value) => emit('update:modelValue', value),
	})
	function showClearIcon() {
		return props.showClear && text.value != ''
	}
	function clear() {
		text.value = ''
	}
</script>
<style lang="scss">
	.UITextbox {
		border: $input-border;
		border-radius: $input-border-radius;
		overflow: hidden;
		background-color: $neutral-50;
		height: 40px;
		input {
			background-color: $neutral-50;
			box-sizing: border-box;
			flex-grow: 1;
			padding: $component-gap;
			border: none;
			outline: none;
		}
		.closeIcon {
			padding-right: $component-gap;
			color: $icon-color-medium;
			cursor: pointer;
			&:hover {
				color: $icon-color-dark;
			}
		}
	}
</style>
