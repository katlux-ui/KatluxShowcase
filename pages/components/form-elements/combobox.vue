<template lang="pug">
	UIGrid(direction="column" flexChild)
		UIPanel
			UICombobox.single-select(:dataProvider="clientSideDataProvider" labelField="label" v-model="selectedItem" closeOnSelect :placeholder="'Select an item'")
		UIPanel
			UICombobox(:dataProvider="clientSideDataProvider" labelField="label" v-model="selectedItem" disabled :placeholder="'Select an item'")
		UIPanel
			UICombobox.multi-select(:dataProvider="clientSideDataProvider" labelField="label" v-model="selectedItem" maxSelectedDisplay="3" multiSelect searchbox :placeholder="'Select an item'")


</template>

<script lang="ts" setup>
	import { ref } from 'vue'
	import { CClientSideDataProvider } from '~/components/NUIToolkit/services/DataProvider/CClientSideDataProvider'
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
	const clientSideDataProvider = new CClientSideDataProvider()
	clientSideDataProvider.setData(items)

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
