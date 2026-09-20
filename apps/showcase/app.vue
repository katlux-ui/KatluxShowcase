<template lang="pug">
div(:data-preset="activePresetAttr")
	NuxtLayout
		NuxtLoadingIndicator
		NuxtPage
	KToastContainer

</template>

<script lang="ts" setup>
import { computed } from 'vue'

const appConfig = useAppConfig()

const activePresetAttr = computed(() => {
	const raw = appConfig.katluxToolkit?.activePreset
	const list = Array.isArray(raw) ? raw : (raw ? [raw] : [])
	const stack = ['default', ...list.filter((p: string) => p && p !== 'default')]
	return stack.join(' ')
})

useHead(() => ({
	htmlAttrs: {
		'data-preset': activePresetAttr.value
	}
}))
</script>
<style lang="scss">
	@use '/assets/scss/index.scss';
</style>
