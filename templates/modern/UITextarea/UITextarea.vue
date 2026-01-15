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
	border: 2px solid #e5e7eb;
	border-radius: 10px;
	background: white;
	padding: 12px 16px;
	font-family: inherit;
	font-size: 15px;
	color: #1f2937;
	resize: vertical;
	outline: none;
	width: 100%;
	box-sizing: border-box;
	transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
	box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
	line-height: 1.5;

	&::placeholder {
		color: #9ca3af;
	}

	&:hover {
		border-color: #d1d5db;
	}

	&:focus {
		border-color: #667eea;
		box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
	}

	&:disabled {
		background-color: #f9fafb;
		border-color: #e5e7eb;
		color: #9ca3af;
		cursor: not-allowed;
	}
}
</style>
