<template lang="pug">
h1 TRangeBucketSensitivity Type
p.api-description Language-independent schema sensitivity classification for range-bucketed fields. Every range-bucketed field must declare an explicit classification — #[code 'standard'] as a conscious choice for non-sensitive columns, or a sensitive class (#[code 'financial'], #[code 'identifier'], #[code 'creditScore'], #[code 'age'], #[code 'sensitiveDate']) — or validation fails closed with #[code ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD] unless #[code rangeBucketPolicy.requireClassification: false] is set for legacy migration.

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

