<template lang="pug">
h1 Textarea
p.api-description Use the KTextarea component for multi-line text input fields.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Multi-line Text Inputs")
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Basic Textarea
						KTextarea(v-model="text1" placeholder="Type something here...")

					KPanel
						template(#header) Custom Rows (8 rows)
						KTextarea(v-model="text2" :rows="8" placeholder="A taller text area...")
			template(#code)
				CodeBlock
					pre.
						// Basic usage
						KTextarea(v-model="text" placeholder="Enter comments")

						// With custom height
						KTextarea(v-model="text" :rows="8")
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KTextarea component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td modelValue (v-model)
									td string
									td -
									td Required. Binding value for the input text
								tr
									td placeholder
									td string
									td ''
									td Input placeholder text
								tr
									td rows
									td number
									td 4
									td Number of text rows (controls the height of the textarea)
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const text1 = ref('')
const text2 = ref('')
</script>

<style lang="scss" scoped>
</style>
