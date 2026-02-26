<template lang="pug">
div(:data-template="activeTemplate")
	NuxtLayout
		NuxtLoadingIndicator
		NuxtPage

</template>

<script lang="ts" setup>
const appConfig = useAppConfig()
const activeTemplate = computed(() => appConfig.katluxToolkit?.activeTemplate || 'default')
</script>
<style lang="scss">
	@use '/assets/scss/index.scss';
</style>
