<template lang="pug">
.UITextbox.modern-textbox
	input(type="text" v-model="text" :placeholder="placeholder")
	.clear-button(v-if="showClearIcon" @click="clear")
		UIIcon(iconname="close" width="16" height="16")
</template>

<script lang="ts" setup>
// Modern template for UITextbox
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
.UITextbox.modern-textbox {
	display: flex;
	align-items: center;
	gap: 8px;
	border: 2px solid #e5e7eb;
	border-radius: 10px;
	background: white;
	height: 48px;
	padding: 0 16px;
	transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
	box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);

	&:focus-within {
		border-color: #667eea;
		box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
	}

	&:hover {
		border-color: #d1d5db;
	}
	
	input {
		flex: 1;
		background: transparent;
		border: none;
		outline: none;
		font-size: 15px;
		color: #1f2937;
		padding: 0;

		&::placeholder {
			color: #9ca3af;
		}
	}
	
	.clear-button {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		background: #f3f4f6;
		color: #6b7280;
		cursor: pointer;
		transition: all 0.2s ease;
		flex-shrink: 0;

		&:hover {
			background: #e5e7eb;
			color: #374151;
			transform: scale(1.1);
		}

		&:active {
			transform: scale(0.95);
		}
	}
}
</style>
