<template lang="pug">
    h1 Buttons
    h2 Large
    .container
        UIButton(size="large") default
        UIButton(type="primary" size="large") primary
        UIButton(type="danger" size="large") danger
        UIButton(type="success" size="large") success
        UIButton(type="warning" size="large") warning
        UIButton(type="info" size="large") info
        UIButton(type="light" size="large") light
        UIButton(type="dark" size="large") dark
    h2 Medium(default)
    .container
        UIButton() default
        UIButton(type="primary") primary
        UIButton(type="danger") danger
        UIButton(type="success") success
        UIButton(type="warning") warning
        UIButton(type="info") info
        UIButton(type="light") light
        UIButton(type="dark") dark
    h2 Small
    .container
        UIButton() default
        UIButton(type="primary" size="small") primary
        UIButton(type="danger" size="small") danger
        UIButton(type="success" size="small") success
        UIButton(type="warning" size="small") warning
        UIButton(type="info" size="small") info
        UIButton(type="light" size="small") light
        UIButton(type="dark" size="small") dark
    h2 disabled
    .container
        UIButton(disabled) default
        UIButton(type="primary" disabled) primary
        UIButton(type="danger" disabled) danger
        UIButton(type="success" disabled) success
        UIButton(type="warning" disabled) warning
        UIButton(type="info" disabled) info
        UIButton(type="light" disabled) light
        UIButton(type="dark" disabled) dark
    h2 loading
    .container
        UIButton(loading) default
        UIButton(type="primary" loading) primary
        UIButton(type="danger" loading) danger
        UIButton(type="success" loading) success
        UIButton(type="warning" loading) warning
        UIButton(type="info" loading) info
        UIButton(type="light" loading) light
        UIButton(type="dark" loading) dark
</template>

<script lang="ts" setup>
	import UIButton from '~/components/UIToolkit/UIButton/index.vue'
</script>

<style lang="scss">
	.container {
		display: flex;
		flex-direction: row;
		flex-wrap: nowrap;
		gap: 20px;
	}
</style>
