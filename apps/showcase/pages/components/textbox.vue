<template lang="pug">
h1 Textbox
p.api-description Use the KTextbox component for standard single-line text input.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Single-line Text Input")
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Basic Textbox
						KTextbox(v-model="text1" placeholder="Type something...")
						.values Value: {{ text1 }}

					KPanel
						template(#header) With Clear Button
						KTextbox(v-model="text2" placeholder="Has a clear button" showClear)
						.values Value: {{ text2 }}

					KPanel
						template(#header) Password Input
						KTextbox(v-model="password" type="password" placeholder="Enter password")
						.values Value: {{ password }}
			template(#code)
				CodeBlock
					pre(v-pre).
						// Basic usage
						KTextbox(v-model="text" placeholder="Enter name")

						// With clear icon
						KTextbox(v-model="text" showClear)

						// Password type
						KTextbox(v-model="password" type="password")
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KTextbox component using these attributes.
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
									td Required. Binding value for the input
								tr
									td placeholder
									td string
									td ''
									td Input placeholder text
								tr
									td showClear
									td boolean
									td false
									td Displays an 'x' icon to clear the input when it has a value
								tr
									td type
									td string
									td 'text'
									td HTML input type ('text', 'password', 'email', 'url', 'tel', 'search', 'number')
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const text1 = ref('')
const text2 = ref('Clear me!')
const password = ref('')
</script>

<style lang="scss" scoped>
.values {
	margin-top: 8px;
	font-size: 14px;
	color: #666;
}
</style>
