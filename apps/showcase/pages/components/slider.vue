<template lang="pug">
h1 Slider
p.api-description Use the KSlider component to allow users to select a single value within a defined range.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Single Value Range Selection")
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Basic Slider
						KSlider(label="Example Label" v-model:value="slider1Value")
						.values Value: {{slider1Value}}

					KPanel
						template(#header) Custom Range (0-1000, step 10)
						KSlider(v-model:value="slider2Value" :min="0" :max="1000" :step="10")
						.values Value: {{slider2Value}}

					KPanel
						template(#header) Decimal Slider (0-10, step 0.5)
						KSlider(v-model:value="slider3Value" :min="0" :max="10" :step="0.5")
						.values Value: {{slider3Value}}

					KPanel
						template(#header) Disabled Slider
						KSlider(v-model:value="slider4Value" disabled)
						.values Disabled
			template(#code)
				CodeBlock
					pre.
						// Basic usage
						KSlider(v-model:value="myValue")

						// With configuration
						KSlider(v-model:value="myValue" :min="0" :max="10" :step="0.5")
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KSlider component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td label
									td string
									td ''
									td There will be a label.
								tr
									td value (v-model)
									td number
									td 0
									td Binding value for the slider handle
								tr
									td min
									td number
									td 0
									td The absolute minimum boundary
								tr
									td max
									td number
									td 100
									td The absolute maximum boundary
								tr
									td step
									td number
									td 1
									td The interval between selectable values
								tr
									td disabled
									td boolean
									td false
									td Disables the slider
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const slider1Value = ref(50)
const slider2Value = ref(500)
const slider3Value = ref(5.0)
const slider4Value = ref(75)
</script>

<style lang="scss" scoped>
.values {
	margin-top: 16px;
	font-size: 14px;
	color: var(--text-secondary, #666);
	text-align: center;
	font-family: monospace;
}
</style>
