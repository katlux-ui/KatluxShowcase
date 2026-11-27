<template lang="pug">
h1 IRangeBucketPolicyOverride Interface
p.api-description Schema/configuration-driven range bucket security policy override. Enforces language-independent minimum widths, bucket counts, and coarse date granularities.

p
	NuxtLink(to="/providers/interfaces/IRangeBucketFieldPolicyRule") 📋 IRangeBucketFieldPolicyRule
	|  · 
	NuxtLink(to="/providers/types/TRangeBucketSensitivity") 🏷️ TRangeBucketSensitivity
	|  · 
	NuxtLink(to="/providers/types/TDateBucketGranularity") 📅 TDateBucketGranularity
	|  · 
	NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") 🔐 IProviderEncryptionOptions

KPanel
	template(#header) Properties
	table.api-table
		thead
			tr
				th Property
				th Type
				th Description
		tbody
			tr
				td defaultMinStep
				td number
				td Minimum numeric bucket width floor applied to all non-class fields (cannot weaken built-in floor without #[code allowNarrowStep]).
			tr
				td defaultMaxBucketCount
				td number
				td Maximum allowed bucket count across a bounded numeric domain (default: 200).
			tr
				td defaultAllowedDateGranularities
				td
					| readonly 
					NuxtLink(to="/providers/types/TDateBucketGranularity") TDateBucketGranularity
					| []
				td Allowed coarse date granularities for general fields (intersected with built-in coarse default #[code ['year', 'quarter', 'month']]).
			tr
				td fieldPolicies
				td
					| Record&lt;string, 
					NuxtLink(to="/providers/types/TRangeBucketSensitivity") TRangeBucketSensitivity
					|  | 
					NuxtLink(to="/providers/interfaces/IRangeBucketFieldPolicyRule") IRangeBucketFieldPolicyRule
					| &gt;
				td Language-independent schema mapping of field names (e.g. #[code 'maas'], #[code 'tckn'], #[code 'dogum_tarihi']) to sensitivity classes or custom rules.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>

