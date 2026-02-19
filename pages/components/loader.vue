<template lang="pug">
	h1 Loader
	
	UIGrid(direction="column")
		UIPanel
			template(#header)
				| Overlay
			UIGrid(direction="column")
				UIGrid(justify="flex-end")
					UIButton(@click="toggleLoading") Toggle Loading
				
				.loader-container
					UILoader(:loading="isLoading" overlay)
					p This represents content that is being loaded.
					p When loading is active, an overlay appears over this content.
					p Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
		
		UIPanel
			template(#header)
				| Inline (Default)
			UIGrid
				UILoader(loading)
		
		UIPanel
			template(#header)
				| Custom Size
			UIGrid
				UILoader(loading size="large")
				UILoader(loading size="medium")
				UILoader(loading size="small")
				// Assuming UILoader might support color or class styling if implemented
				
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
