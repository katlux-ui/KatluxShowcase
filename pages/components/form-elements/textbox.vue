<template lang="pug">
	UITextbox(v-model="text" placeholder="name")

</template>

<script lang="ts" setup>
	import UITextbox from '~/components/UIToolkit/form-elements/UITextbox/index.vue'
	const text = ref(' hello world')
</script>

<style lang="sass"></style>
