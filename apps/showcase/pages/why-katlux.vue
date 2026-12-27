<template lang="pug">
.why-katlux-redirect
	p Redirecting to Why Katlux...
	NuxtLink(to="/home/why-katlux") Click here if not redirected automatically.
</template>

<script setup lang="ts">
await navigateTo('/home/why-katlux', { redirectCode: 301 })
</script>
