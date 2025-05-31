<template lang="pug">
	div radio {{radioModel}}

	UIRadiobox(v-model="radioModel" value="radio1") radio1
	UIRadiobox(v-model="radioModel" value="radio2") radio2
	UIRadiobox(v-model="radioModel" value="radio3") radio3
	UIRadiobox(v-model="radioModel" value="radio4") radio4
	UIRadiobox(v-model="radioModel" value="radio5" disabled) radio5

</template>

<script lang="ts" setup>
	import UIRadiobox from '~/components/UIToolkit/form-elements/UIRadiobox/index.vue'

	const radioModel = ref()
</script>

<style lang="sass"></style>
