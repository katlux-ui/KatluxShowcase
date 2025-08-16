<template lang="pug">
	UIGrid(direction="column" flexChild)
		UIPanel
			UICombobox.single-select(:options="items" :selected="selectedItem" closeOnSelect)
		UIPanel
			UICombobox(:options="items" :selected="selectedItem" disabled)
			div asdasd

		UIPanel
			UICombobox.multi-select(:options="items" :selected="selectedItem" maxSelectedDisplay="3" multiSelect searchbox)


</template>

<script lang="ts" setup>
	import { ref } from 'vue'

	const items = [
		{ label: 'Apple', value: 'apple' },
		{ label: 'Banana', value: 'banana' },
		{ label: 'Cherry', value: 'cherry' },
		{ label: 'Date', value: 'date' },
		{ label: 'Elderberry', value: 'elderberry' },
		{ label: 'Fig', value: 'fig' },
		{ label: 'Grape', value: 'grape' },
		{ label: 'Honeydew', value: 'honeydew' },
		{ label: 'Kiwi', value: 'kiwi' },
		{ label: 'Lemon', value: 'lemon' },
	]

	const selectedItem = ref(items[2]) // Pre-select Cherry as default
</script>

<style lang="scss">
	.single-select {
		width: 500px;
	}
	.multi-select {
		width: 500px;
	}
</style>
