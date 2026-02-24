<template lang="pug">
	KPanel
		template(#header) KTextbox examples
		KTextbox(v-model="text" placeholder="name" showClear)

</template>

<script lang="ts" setup>
	const text = ref(' hello world')
</script>

<style lang="sass"></style>
