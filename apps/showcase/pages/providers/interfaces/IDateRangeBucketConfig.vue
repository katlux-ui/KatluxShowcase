<template lang="pug">
h1 IDateRangeBucketConfig Interface
p.api-description Configuration for date/timestamp shadow range bucketing. Coarse granularities (#[code 'year'], #[code 'quarter'], #[code 'month']) are allowed by default; fine granularities (#[code 'week'], #[code 'day']) throw #[code ERR_BUCKET_STEP_TOO_NARROW] unless #[code allowNarrowGranularity: true] is set.

p
	NuxtLink(to="/providers/types/TRangeBucketConfig") 📦 TRangeBucketConfig
	|  · 
	NuxtLink(to="/providers/types/TDateBucketGranularity") 📅 TDateBucketGranularity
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
				td 'date'
				td Discriminator for date range bucketing.
			tr
				td granularity
				td
					NuxtLink(to="/providers/types/TDateBucketGranularity") TDateBucketGranularity
				td Date bucket granularity (defaults to #[code 'month']).
			tr
				td minDate / maxDate
				td Date | string | number
				td Explicit domain bounds for open-ended date queries without #[code knownBuckets].
			tr
				td sensitivity
				td
					NuxtLink(to="/providers/types/TRangeBucketSensitivity") TRangeBucketSensitivity
				td Language-independent sensitivity classification for this field.
			tr
				td allowedGranularities
				td
					| readonly 
					NuxtLink(to="/providers/types/TDateBucketGranularity") TDateBucketGranularity
					| []
				td Optional tighter subset of permitted date granularities for this field.
			tr
				td allowNarrowGranularity
				td boolean
				td Explicit per-field opt-in to allow fine granularities (#[code 'week'], #[code 'day'], or #[code 'month'] on sensitive dates) with a warning.
			tr
				td allowSensitiveBucket
				td boolean
				td Explicit opt-in to allow range bucketing on high-sensitivity fields.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>

