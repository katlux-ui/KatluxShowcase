<template lang="pug">

UIPanel
	template(#header) Checkbox
	UIGrid(direction="column")
		UICheckbox(v-model="checkbox1Checked") Checkbox1({{checkbox1Checked}})
		UICheckbox(disabled) Checkbox1

</template>

<script lang="ts" setup>
	const checkbox1Checked = ref(false)
</script>

<style lang="sass"></style>
