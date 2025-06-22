<template lang="pug">
	UIPanel
		template(#header) UITextbox examples
		UITextbox(v-model="text" placeholder="name" showClear)

</template>

<script lang="ts" setup>
	const text = ref(' hello world')
</script>

<style lang="sass"></style>
