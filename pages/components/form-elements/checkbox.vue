<template lang="pug">


	UICheckbox(v-model="checkbox1Checked") Checkbox1({{checkbox1Checked}})
	UICheckbox(disabled) Checkbox1

</template>

<script lang="ts" setup>
	const checkbox1Checked = ref(false)
</script>

<style lang="sass"></style>
