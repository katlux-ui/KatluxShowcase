<template lang="pug">
	KButton(type="primary" @click="openDropdown") Open Dropdown
	KDropdown(:isOpen="isOpen") Lorem ipsum dolor sit amet, consectetur adipiscing elit sed.

</template>

<script lang="ts" setup>
	const isOpen = ref(false)
	function openDropdown() {
		isOpen.value = !isOpen.value
	}
</script>

<style lang="sass"></style>
