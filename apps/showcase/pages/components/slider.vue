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
						KSlider(label="Example Label" v-model="slider1Value")
						.values Value: {{slider1Value}}

					KPanel
						template(#header) Custom Range (0-1000, step 10)
						KSlider(v-model:value="slider2Value" :min="0" :max="1000" :step="10")
						.values Value: {{slider2Value}}

					KPanel
						template(#header) Decimal Slider (0-10, step 0.5)
						KSlider(v-model="slider3Value" :min="0" :max="10" :step="0.5")
						.values Value: {{slider3Value}}

					KPanel
						template(#header) Disabled Slider
						KSlider(v-model="slider4Value" disabled)
						.values Disabled
			template(#code)
				CodeBlock
					pre.
						// Standard v-model usage
						KSlider(v-model="myValue")

						// Alternative v-model:value usage
						KSlider(v-model:value="myValue")

						// With configuration
						KSlider(v-model="myValue" :min="0" :max="10" :step="0.5")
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
									td v-model / modelValue
									td number
									td 0
									td Primary two-way binding value for the slider handle
								tr
									td v-model:value / value
									td number
									td undefined
									td Alternative two-way binding value for backwards compatibility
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
					KPanel
						template(#header) Events
						p.api-description Interactivity events emitted by KSlider.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td @update:modelValue
									td (value: number)
									td Emitted when slider value changes (for standard v-model)
								tr
									td @update:value
									td (value: number)
									td Emitted when slider value changes (for v-model:value)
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
	color: var(--font-color-primary);
	font-weight: 500;
	text-align: center;
	font-family: monospace;
}
</style>
