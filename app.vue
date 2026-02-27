<template lang="pug">
div(:data-preset="activePreset")
	NuxtLayout
		NuxtLoadingIndicator
		NuxtPage

</template>

<script lang="ts" setup>
const appConfig = useAppConfig()
const activePreset = computed(() => appConfig.katluxToolkit?.activePreset || 'default')
</script>
<style lang="scss">
	@use '/assets/scss/index.scss';
</style>
