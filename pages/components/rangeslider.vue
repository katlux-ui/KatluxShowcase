<template lang="pug">
UIPanel
	template(#header) Range Slider
	UIGrid(direction="column")
		.example
			UIRangeSlider(v-model:minValue="range1Min" v-model:maxValue="range1Max")
			.values Min: {{range1Min}} | Max: {{range1Max}}
		
		.example
			UIRangeSlider(v-model:minValue="range2Min" v-model:maxValue="range2Max" :min="0" :max="1000" :step="10")
			.values Min: {{range2Min}} | Max: {{range2Max}}
		
		.example
			UIRangeSlider(v-model:minValue="range3Min" v-model:maxValue="range3Max" :min="0" :max="10" :step="0.5")
			.values Min: {{range3Min}} | Max: {{range3Max}}
		
		.example
			UIRangeSlider(v-model:minValue="range4Min" v-model:maxValue="range4Max" disabled)
			.values Disabled

</template>

<script lang="ts" setup>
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
.example {
	padding: 20px;
	width: 100%;
	box-sizing: border-box;
	
	.values {
		margin-top: 10px;
		font-size: 14px;
		color: var(--text-secondary);
		text-align: center;
	}
}
</style>
