<template lang="pug">
h1 IRangeBucketFieldPolicyRule Interface
p.api-description Custom per-field range bucket policy rule used inside #[code IRangeBucketPolicyOverride.fieldPolicies].

p
	NuxtLink(to="/providers/interfaces/IRangeBucketPolicyOverride") 🛡️ IRangeBucketPolicyOverride
	|  · 
	NuxtLink(to="/providers/types/TRangeBucketSensitivity") 🏷️ TRangeBucketSensitivity
	|  · 
	NuxtLink(to="/providers/types/TDateBucketGranularity") 📅 TDateBucketGranularity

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
				td classification
				td
					NuxtLink(to="/providers/types/TRangeBucketSensitivity") TRangeBucketSensitivity
				td Sensitivity classification for the field (required unless #[code config.sensitivity] is declared or #[code rangeBucketPolicy.requireClassification: false] is opted in for migration).
			tr
				td minStep
				td number
				td Minimum numeric bucket step width floor.
			tr
				td maxBucketCount
				td number
				td Maximum allowed bucket count across a bounded domain.
			tr
				td allowedGranularities
				td
					| readonly 
					NuxtLink(to="/providers/types/TDateBucketGranularity") TDateBucketGranularity
					| []
				td Permitted date granularities for this field.
			tr
				td minBucketOccupancy
				td number
				td Optional per-field index-time k-anonymity floor (integer &gt;= 1) overriding #[code IRangeBucketPolicyOverride.minBucketOccupancy].
			tr
				td minBucketOccupancyAction
				td 'warn' | 'throw'
				td Optional per-field action (#[code 'warn'] or #[code 'throw']) when bucket occupancy falls below #[code minBucketOccupancy].
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>

