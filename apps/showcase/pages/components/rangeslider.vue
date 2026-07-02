<template lang="pug">
h1 RangeSlider
p.api-description Use the KRangeSlider component to allow users to select a range of values with two handles.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Dual Handle Range Selection")
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Basic Range Slider
						KRangeSlider(label="Example Label" v-model:minValue="range1Min" v-model:maxValue="range1Max")
						.values Min: {{range1Min}} | Max: {{range1Max}}

					KPanel
						template(#header) Custom Range (0-1000, step 10)
						KRangeSlider(v-model:minValue="range2Min" v-model:maxValue="range2Max" :min="0" :max="1000" :step="10")
						.values Min: {{range2Min}} | Max: {{range2Max}}

					KPanel
						template(#header) Decimal Slider (0-10, step 0.5)
						KRangeSlider(v-model:minValue="range3Min" v-model:maxValue="range3Max" :min="0" :max="10" :step="0.5")
						.values Min: {{range3Min}} | Max: {{range3Max}}

					KPanel
						template(#header) Disabled Slider
						KRangeSlider(v-model:minValue="range4Min" v-model:maxValue="range4Max" disabled)
						.values Disabled
			template(#code)
				CodeBlock
					pre.
						KRangeSlider(v-model:minValue="minVal" v-model:maxValue="maxVal" :min="0" :max="100" :step="5")
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KRangeSlider component using these attributes.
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
									td minValue (v-model)
									td number
									td 0
									td Binding value for the lower range handle
								tr
									td maxValue (v-model)
									td number
									td 100
									td Binding value for the upper range handle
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

const range1Min = ref(20)
const range1Max = ref(80)

const range2Min = ref(200)
const range2Max = ref(800)

const range3Min = ref(2.5)
const range3Max = ref(7.5)

const range4Min = ref(30)
const range4Max = ref(70)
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
