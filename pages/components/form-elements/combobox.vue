<template lang="pug">
	UIGrid(direction="column" flexChild)
		UIPanel
			UICombobox.single-select(:options="items" v-model="selectedItem" closeOnSelect)
		UIPanel
			UICombobox(:options="items" v-model="selectedItem" disabled)
		UIPanel
			UICombobox.multi-select(:options="items" v-model="selectedItem" maxSelectedDisplay="3" multiSelect searchbox)


</template>

<script lang="ts" setup>
	import { ref } from 'vue'

	const items = [
		{ label: 'Apple' },
		{ label: 'Banana' },
		{ label: 'Cherry' },
		{ label: 'Date' },
		{ label: 'Elderberry' },
		{ label: 'Fig' },
		{ label: 'Grape' },
		{ label: 'Honeydew' },
		{ label: 'Kiwi' },
		{ label: 'Lemon' },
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
