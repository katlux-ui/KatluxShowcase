<template lang="pug">
h1 IRangeBucketPolicyOverride Interface
p.api-description Schema/configuration-driven range bucket security policy override. Enforces fail-closed explicit sensitivity classification by default (#[code requireClassification: true]), language-independent minimum widths, bucket counts, and coarse date granularities.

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
				td requireClassification
				td boolean
				td Require every range-bucketed field to declare an explicit sensitivity classification (#[code config.sensitivity], #[code options.sensitivity], or #[code fieldPolicies[field]]) before bucketing is permitted (default: #[code true], throwing #[code ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD]). Set to #[code false] only as a temporary legacy migration opt-out (emits a warning while keeping universal floors and keyword heuristics active).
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
				td minBucketOccupancy
				td number
				td Optional index-time k-anonymity floor: minimum number of indexed rows (integer &gt;= 1) required in every populated shadow bucket. Omit or leave #[code undefined] to opt out; invalid values throw #[code ERR_BUCKET_OCCUPANCY_INVALID_CONFIG].
			tr
				td minBucketOccupancyAction
				td 'warn' | 'throw'
				td Action taken at index build time when any populated shadow bucket holds fewer than #[code minBucketOccupancy] rows (default: #[code 'warn']; #[code 'throw'] fails closed with #[code ERR_BUCKET_OCCUPANCY_TOO_LOW]).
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

