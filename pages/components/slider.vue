<template lang="pug">
UIPanel
	template(#header) Slider
	UIGrid(direction="column")
		.example
			h3 Basic Slider
			UISlider(v-model:value="slider1Value")
			.values Value: {{slider1Value}}
		
		.example
			h3 Custom Range (0-1000, step 10)
			UISlider(v-model:value="slider2Value" :min="0" :max="1000" :step="10")
			.values Value: {{slider2Value}}
		
		.example
			h3 Decimal Slider (0-10, step 0.5)
			UISlider(v-model:value="slider3Value" :min="0" :max="10" :step="0.5")
			.values Value: {{slider3Value}}
		
		.example
			h3 Disabled Slider
			UISlider(v-model:value="slider4Value" disabled)
			.values Disabled

</template>

<script lang="ts" setup>
const slider1Value = ref(50)
const slider2Value = ref(500)
const slider3Value = ref(5.0)
const slider4Value = ref(75)
</script>

<style lang="scss" scoped>
.example {
	padding: 20px;
	width: 100%;
	box-sizing: border-box;
	
	h3 {
		margin: 0 0 10px 0;
		font-size: 16px;
		font-weight: 600;
		color: var(--text-primary);
	}
	
	.values {
		margin-top: 10px;
		font-size: 14px;
		color: var(--text-secondary);
		text-align: center;
	}
}
</style>
