<template lang="pug">
textarea.KTextarea(v-model="text" :placeholder="placeholder" :rows="rows")
</template>

<script lang="ts" setup>
// Default template for KTextarea
const text = defineModel<string>('text')

defineProps<{
	placeholder: string
	rows: number
}>()
</script>

<style lang="scss" scoped>
.KTextarea {
	border: var(--input-border);
	border-radius: var(--input-border-radius);
	background-color: var(--neutral-50);
	padding: var(--component-gap);
	font-family: inherit;
	font-size: 14px;
	resize: vertical;
	outline: none;
	width: 100%;
	box-sizing: border-box;

	&:focus {
		border-color: var(--input-focus-border-color);
	}
}
</style>
