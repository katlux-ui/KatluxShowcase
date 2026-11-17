<template lang="pug">
h1 Loader
p.api-description Use the KLoader component to indicate that a background process like an HTTP request or data computation is ongoing.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Progress Indication")
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Overlay
						KGrid(direction="column")
							KGrid(justify="flex-end")
								KButton(@click="toggleLoading") Toggle Loading

							.loader-container
								KLoader(:loading="isLoading" overlay label="Fetching records...")
								p This represents content that is being loaded.
								p When loading is active, an overlay appears over this content.
								p Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.

					KPanel
						template(#header) Inline (Default)
						KGrid
							KLoader(loading)

					KPanel
						template(#header) Custom Size
						KGrid
							KLoader(loading size="large")
							KLoader(loading size="medium")
							KLoader(loading size="small")
			template(#code)
				CodeBlock
					pre.
						// Overlay usage (covers parent container which should have position: relative)
						.loader-container
						  KLoader(:loading="isLoading" overlay label="Fetching records...")
						  p Content inside container

						// Inline usage
						KLoader(loading size="small")
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KLoader component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td loading
									td boolean
									td false
									td Controls the visibility of the loader
								tr
									td overlay
									td boolean
									td false
									td Overlays the loader across the parent container
								tr
									td size
									td 'small' | 'medium' | 'large'
									td 'medium'
									td The size of the loader
								tr
									td label
									td string
									td undefined
									td Optional status label displayed below the spinner (can also be overridden via the default slot)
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
	border: 1px solid var(--border-color-medium);
	padding: 20px;
	background-color: var(--background-color-light);
}
</style>
