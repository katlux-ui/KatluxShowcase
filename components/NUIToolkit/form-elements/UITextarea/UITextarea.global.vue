<template lang="pug">
	UIGrid(align="center").UITextarea
		textarea(v-model="text" :placeholder="placeholder" rows="4")
</template>
<script lang="ts" setup>
	const props = defineProps<{
		placeholder: string
	}>()

	const text = ref('')
</script>
<style lang="scss">
	.UITextarea {
		border: $input-border;
		border-radius: $input-border-radius;
		overflow: hidden;
		background-color: $neutral-50;
		textarea {
			background-color: $neutral-50;
			box-sizing: border-box;
			flex-grow: 1;
			padding: $component-gap;
			border: none;
			outline: none;
			resize: vertical;
			font-family: inherit;
			font-size: inherit;
		}
	}
</style>
