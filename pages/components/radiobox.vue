<template lang="pug">
KPanel
	template(#header) Radiobox
	KGrid(direction="column")
		KRadiobox(v-model="radioModel" value="radio1") radio1
		KRadiobox(v-model="radioModel" value="radio2") radio2
		KRadiobox(v-model="radioModel" value="radio3") radio3
		KRadiobox(v-model="radioModel" value="radio4") radio4
		KRadiobox(v-model="radioModel" value="radio5" disabled) radio5

</template>

<script lang="ts" setup>
	const radioModel = ref()
</script>

<style lang="sass"></style>
