<template lang="pug">
.KTextbox.modern-textbox
	input(:type="props.type" v-model="text" :placeholder="placeholder")
	.clear-button(v-if="showClearIcon" @click="clear")
		KIcon(iconname="close" width="16" height="16")
</template>

<script lang="ts" setup>
import { computed } from 'vue'
// Modern template for KTextbox
const props = defineProps<{
	text: string
	showClearIcon: boolean
	clear: () => void
	placeholder: string
	type: string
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
.KTextbox.modern-textbox {
	display: flex;
	align-items: center;
	gap: var(--gap-sm);
	border: 2px solid var(--border-color-medium);
	border-radius: var(--border-radius-sm);
	background: var(--background-color);
	height: 48px;
	padding: 0 var(--gap-md);
	transition: all var(--transition-bounce);
	box-shadow: var(--shadow-sm);

	&:focus-within {
		border-color: var(--primary-500);
		box-shadow: var(--input-focus-shadow), var(--shadow-sm);
	}

	&:hover {
		border-color: var(--neutral-400);
	}
	
	input {
		flex: 1;
		background: transparent;
		border: none;
		outline: none;
		font-size: 15px;
		color: var(--font-color-primary);
		padding: 0;

		&::placeholder {
			color: var(--neutral-400);
		}
	}
	
	.clear-button {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		background: var(--neutral-200);
		color: var(--neutral-500);
		cursor: pointer;
		transition: all var(--transition-fast);
		flex-shrink: 0;

		&:hover {
			background: var(--neutral-300);
			color: var(--neutral-700);
			transform: scale(1.1);
		}

		&:active {
			transform: scale(0.95);
		}
	}
}
</style>
