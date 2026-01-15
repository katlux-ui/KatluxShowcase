<template lang="pug">
textarea.UITextarea(v-model="text" :placeholder="placeholder" :rows="rows")
</template>

<script lang="ts" setup>
// Default template for UITextarea
const text = defineModel<string>('text')

defineProps<{
	placeholder: string
	rows: number
}>()
</script>

<style lang="scss" scoped>
.UITextarea {
	border: $input-border;
	border-radius: $input-border-radius;
	background-color: $neutral-50;
	padding: $component-gap;
	font-family: inherit;
	font-size: 14px;
	resize: vertical;
	outline: none;
	width: 100%;
	box-sizing: border-box;

	&:focus {
		border-color: darken($neutral-900, 10%);
	}
}
</style>
