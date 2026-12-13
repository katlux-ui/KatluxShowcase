<template lang="pug">
h1 TRangeBucketConfig Type
p.api-description Union type of all deterministic shadow-bucket range index configurations supported by #[code @katlux/providers].

p
	NuxtLink(to="/providers/interfaces/IDateRangeBucketConfig") 📅 IDateRangeBucketConfig
	|  · 
	NuxtLink(to="/providers/interfaces/ISteppedRangeBucketConfig") 🪜 ISteppedRangeBucketConfig
	|  · 
	NuxtLink(to="/providers/interfaces/ITierRangeBucketConfig") 🏷️ ITierRangeBucketConfig
	|  · 
	NuxtLink(to="/providers/interfaces/IRangeBucketPolicyOverride") 🛡️ IRangeBucketPolicyOverride
	|  · 
	NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") 🔐 IProviderEncryptionOptions

KPanel
	template(#header) Definition
	pre.code-preview.
		export type TRangeBucketConfig =
		  | IDateRangeBucketConfig
		  | ISteppedRangeBucketConfig
		  | ITierRangeBucketConfig
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>

