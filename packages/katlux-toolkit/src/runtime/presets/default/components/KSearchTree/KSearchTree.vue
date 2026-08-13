<template lang="pug">
.KSearchTree
	label.k-input-label(v-if="label") {{ label }}
	// Impl
</template>
<script lang="ts" setup>
const props = defineProps<{
	label?: string
}>()
</script>
<style lang="scss">

</style>
