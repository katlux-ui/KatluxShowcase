<template lang="pug">
.encryption-redirect
	p Redirecting to Encryption &amp; SSR Security Guide...
	NuxtLink(to="/providers/request/encryption") Click here if not redirected automatically.
</template>

<script setup lang="ts">
await navigateTo('/providers/request/encryption', { redirectCode: 301 })
</script>

