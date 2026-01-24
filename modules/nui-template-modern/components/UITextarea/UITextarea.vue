<template lang="pug">
textarea.UITextarea.modern-textarea(v-model="text" :placeholder="placeholder" :rows="rows")
</template>

<script lang="ts" setup>
// Modern template for UITextarea
const text = defineModel<string>('text')

defineProps<{
	placeholder: string
	rows: number
}>()
</script>

<style lang="scss" scoped>
.UITextarea.modern-textarea {
	border: 2px solid var(--border-color-medium);
	border-radius: var(--border-radius-sm);
	background: var(--background-color);
	padding: var(--gap-sm) var(--gap-md);
	font-family: var(--font-family);
	font-size: var(--font-size-md);
	color: var(--font-color-primary);
	resize: vertical;
	outline: none;
	width: 100%;
	box-sizing: border-box;
	transition: all var(--transition-bounce);
	box-shadow: var(--shadow-sm);
	line-height: 1.5;

	&::placeholder {
		color: var(--neutral-400);
	}

	&:hover {
		border-color: var(--neutral-400);
	}

	&:focus {
		border-color: var(--primary-500);
		box-shadow: var(--input-focus-shadow), var(--shadow-sm);
	}

	&:disabled {
		background-color: var(--neutral-100);
		border-color: var(--neutral-200);
		color: var(--neutral-400);
		cursor: not-allowed;
	}
}
</style>
