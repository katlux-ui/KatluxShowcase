<template lang="pug">
h1 TDateBucketGranularity Type
p.api-description Date bucketing granularity options for shadow range buckets. Coarse granularities (#[code 'year'], #[code 'quarter'], #[code 'month']) are allowed by default across all fields; fine granularities (#[code 'week'], #[code 'day']) require explicit #[code allowNarrowGranularity: true].

p
	NuxtLink(to="/providers/interfaces/IDateRangeBucketConfig") 📅 IDateRangeBucketConfig
	|  · 
	NuxtLink(to="/providers/interfaces/IRangeBucketPolicyOverride") 🛡️ IRangeBucketPolicyOverride

KPanel
	template(#header) Definition
	pre.code-preview.
		export type TDateBucketGranularity = 'year' | 'quarter' | 'month' | 'week' | 'day'
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>

