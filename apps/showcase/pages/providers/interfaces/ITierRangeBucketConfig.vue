<template lang="pug">
h1 ITierRangeBucketConfig Interface
p.api-description Configuration for tier / threshold numeric shadow range bucketing. Enforces fail-closed explicit sensitivity classification (#[code sensitivity: 'standard'] or a sensitive class; #[code ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD] otherwise), finite threshold validation (#[code ERR_BUCKET_INVALID_THRESHOLDS] on #[code NaN]/#[code Infinity]), universal minimum threshold gap (#[code DEFAULT_MIN_BUCKET_STEP = 100]), and maximum tier count (#[code DEFAULT_MAX_BUCKET_COUNT = 200]).

p
	NuxtLink(to="/providers/types/TRangeBucketConfig") 📦 TRangeBucketConfig
	|  · 
	NuxtLink(to="/providers/types/TRangeBucketSensitivity") 🏷️ TRangeBucketSensitivity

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
				td type
				td 'tier' | 'threshold'
				td Discriminator for tier/threshold bucketing.
			tr
				td thresholds
				td number[]
				td Sorted or unsorted array of finite numeric threshold boundaries (#[code ERR_BUCKET_INVALID_THRESHOLDS] if any entry is #[code NaN], #[code Infinity], or non-numeric).
			tr
				td sensitivity
				td
					NuxtLink(to="/providers/types/TRangeBucketSensitivity") TRangeBucketSensitivity
				td Required by default (#[code ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD] if omitted unless classified via #[code rangeBucketPolicy.fieldPolicies] or migrated with #[code requireClassification: false]). Use #[code 'standard'] as a conscious choice for non-sensitive fields, or a sensitive class.
			tr
				td minStep / minBucketWidth
				td number
				td Tighten-only minimum threshold gap floor above policy default.
			tr
				td maxBucketCount
				td number
				td Optional tighter maximum tier bucket count cap (default: 200).
			tr
				td allowNarrowStep
				td boolean
				td Explicit opt-in to allow threshold gaps below the effective floor (emits a warning).
			tr
				td allowSensitiveBucket
				td boolean
				td Explicit opt-in to allow range bucketing on high-sensitivity fields.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>

