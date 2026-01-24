<template lang="pug">
UIGrid(align="center" noGap).UITextbox
	input(type="text" v-model="text" :placeholder="placeholder")
	UIIcon(v-if="showClearIcon" @click="clear" iconname="close" width="12" height="12").closeIcon
</template>

<script lang="ts" setup>
// Default template for UITextbox
const props = defineProps<{
	text: string
	showClearIcon: boolean
	clear: () => void
	placeholder: string
}>()

const emit = defineEmits<{
	(e: 'update:text', value: string): void
}>()

const text = computed({
	get: () => props.text,
	set: (value) => emit('update:text', value)
})
</script>

<style lang="scss" scoped>
.UITextbox {
	border: var(--input-border);
	border-radius: var(--input-border-radius);
	overflow: hidden;
	background-color: var(--neutral-50);
	height: 40px;
	
	input {
		background-color: var(--neutral-50);
		box-sizing: border-box;
		flex-grow: 1;
		padding: var(--component-gap);
		border: none;
		outline: none;
	}
	
	.closeIcon {
		padding-right: var(--component-gap);
		color: var(--icon-color-medium);
		cursor: pointer;
		
		&:hover {
			color: var(--icon-color-dark);
		}
	}
}
</style>
