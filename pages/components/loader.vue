<template lang="pug">
	h1 Loader
	
	KGrid(direction="column")
		KPanel
			template(#header)
				| Overlay
			KGrid(direction="column")
				KGrid(justify="flex-end")
					KButton(@click="toggleLoading") Toggle Loading
				
				.loader-container
					KLoader(:loading="isLoading" overlay)
					p This represents content that is being loaded.
					p When loading is active, an overlay appears over this content.
					p Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
		
		KPanel
			template(#header)
				| Inline (Default)
			KGrid
				KLoader(loading)
		
		KPanel
			template(#header)
				| Custom Size
			KGrid
				KLoader(loading size="large")
				KLoader(loading size="medium")
				KLoader(loading size="small")
				// Assuming KLoader might support color or class styling if implemented
				
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const isLoading = ref(false)

function toggleLoading() {
	isLoading.value = true
	setTimeout(() => {
		isLoading.value = false
	}, 3000)
}
</script>

<style lang="scss" scoped>
.loader-container {
	position: relative;
	min-height: 200px;
	border: 1px solid #ccc;
	padding: 20px;
	background-color: #f9f9f9;
}
</style>
