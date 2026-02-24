<template lang="pug">
	h1 Buttons
	
	KGrid(direction="column")
		KPanel
			template(#header)
				h2 Large
			KGrid
				KButton(size="large") default
				KButton(type="primary" size="large") primary
				KButton(type="danger" size="large") danger
				KButton(type="success" size="large") success
				KButton(type="warning" size="large") warning
				KButton(type="info" size="large") info
				KButton(type="light" size="large") light
				KButton(type="dark" size="large") dark
		KPanel
			template(#header)
				h2 Medium(default)
			KGrid
				KButton() default
				KButton(type="primary") primary
				KButton(type="danger") danger
				KButton(type="success") success
				KButton(type="warning") warning
				KButton(type="info") info
				KButton(type="light") light
				KButton(type="dark") dark
		KPanel
			template(#header)
				h2 Small
			KGrid
				KButton() default
				KButton(type="primary" size="small") primary
				KButton(type="danger" size="small") danger
				KButton(type="success" size="small") success
				KButton(type="warning" size="small") warning
				KButton(type="info" size="small") info
				KButton(type="light" size="small") light
				KButton(type="dark" size="small") dark
		KPanel
			template(#header)
				h2 disabled
			KGrid
				KButton(disabled) default
				KButton(type="primary" disabled) primary
				KButton(type="danger" disabled) danger
				KButton(type="success" disabled) success
				KButton(type="warning" disabled) warning
				KButton(type="info" disabled) info
				KButton(type="light" disabled) light
				KButton(type="dark" disabled) dark
		KPanel
			template(#header)
				h2 loading
			KGrid
				KButton(loading) default
				KButton(type="primary" loading) primary
				KButton(type="danger" loading) danger
				KButton(type="success" loading) success
				KButton(type="warning" loading) warning
				KButton(type="info" loading) info
				KButton(type="light" loading) light
				KButton(type="dark" loading) dark
</template>

<script lang="ts" setup></script>

<style lang="scss">
	.container {
	}
</style>
