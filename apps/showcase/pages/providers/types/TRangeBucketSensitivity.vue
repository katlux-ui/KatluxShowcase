<template lang="pug">
h1 TRangeBucketSensitivity Type
p.api-description Language-independent schema sensitivity classification for range-bucketed fields.

p
	NuxtLink(to="/providers/interfaces/IRangeBucketFieldPolicyRule") 📋 IRangeBucketFieldPolicyRule
	|  · 
	NuxtLink(to="/providers/interfaces/IRangeBucketPolicyOverride") 🛡️ IRangeBucketPolicyOverride
	|  · 
	NuxtLink(to="/providers/types/TRangeBucketConfig") 📦 TRangeBucketConfig

KPanel
	template(#header) Definition
	pre.code-preview.
		export type TRangeBucketSensitivity =
		  | 'standard'
		  | 'financial'
		  | 'identifier'
		  | 'creditScore'
		  | 'age'
		  | 'sensitiveDate'
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>

