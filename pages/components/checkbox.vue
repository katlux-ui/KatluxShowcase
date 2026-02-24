<template lang="pug">

KPanel
	template(#header) Checkbox
	KGrid(direction="column")
		KCheckbox(v-model="checkbox1Checked") Checkbox1({{checkbox1Checked}})
		KCheckbox(disabled) Checkbox1

</template>

<script lang="ts" setup>
	const checkbox1Checked = ref(false)
</script>

<style lang="sass"></style>
