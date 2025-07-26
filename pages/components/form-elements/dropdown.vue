<template lang="pug">
	UIButton(type="primary" @click="openDropdown") Open Dropdown
	UIDropdown(:isOpen="isOpen") Lorem ipsum dolor sit amet, consectetur adipiscing elit sed.

</template>

<script lang="ts" setup>
	const isOpen = ref(false)
	function openDropdown() {
		isOpen.value = !isOpen.value
	}
</script>

<style lang="sass"></style>
