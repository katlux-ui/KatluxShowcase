<template lang="pug">
.KTextbox-wrapper
	KGrid(align="center" noGap wrap="nowrap" :class="validation ? `is-${validation}` : ''").KTextbox
		input(:type="props.type" v-model="text" :placeholder="placeholder")
		KIcon(v-if="showClear" @click.stop="clear" @mousedown.stop iconname="close" width="10" height="10").closeIcon
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
import { computed } from 'vue'
// Default template for KTextbox
const props = defineProps<{
	text: string
	showClear: boolean
	clear: () => void
	placeholder: string
	type: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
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
.KTextbox {
	border: var(--input-border);
	border-radius: var(--input-border-radius);
	overflow: hidden;
	background-color: var(--neutral-50);
	height: 40px;
	
	input {
		background-color: var(--neutral-50);
		box-sizing: border-box;
		flex-grow: 1;
		min-width: 0;
		padding: var(--component-gap);
		border: none;
		outline: none;
	}
	
	.closeIcon {
		padding-right: var(--component-gap);
		color: var(--icon-color-medium);
		cursor: pointer;
		flex-shrink: 0;
		min-width: 10px;
		
		&:hover {
			color: var(--icon-color-dark);
		}
	}
}
</style>
