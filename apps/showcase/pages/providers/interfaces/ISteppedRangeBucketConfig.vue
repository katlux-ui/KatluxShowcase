<template lang="pug">
h1 ISteppedRangeBucketConfig Interface
p.api-description Configuration for stepped numeric shadow range bucketing. Enforces fail-closed explicit sensitivity classification (#[code sensitivity: 'standard'] or a sensitive class; #[code ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD] otherwise), universal minimum width (#[code DEFAULT_MIN_BUCKET_STEP = 100]), and maximum bucket count cap (#[code DEFAULT_MAX_BUCKET_COUNT = 200], checked upfront on bounded domains and across observed indexed or resolved buckets on open-ended domains).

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
				td 'stepped'
				td Discriminator for stepped numeric bucketing.
			tr
				td step
				td number
				td Bucket interval width.
			tr
				td min / max / floor / ceiling
				td number
				td Optional domain bounds for open-ended queries and bucket-density validation.
			tr
				td sensitivity
				td
					NuxtLink(to="/providers/types/TRangeBucketSensitivity") TRangeBucketSensitivity
				td Required by default (#[code ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD] if omitted unless classified via #[code rangeBucketPolicy.fieldPolicies] or migrated with #[code requireClassification: false]). Use #[code 'standard'] as a conscious choice for non-sensitive fields, or a sensitive class.
			tr
				td minStep / minBucketWidth
				td number
				td Tighten-only minimum bucket width floor above policy default.
			tr
				td maxBucketCount
				td number
				td Optional tighter maximum bucket count cap across a bounded or observed numeric domain (default: 200).
			tr
				td allowNarrowStep
				td boolean
				td Explicit opt-in to allow steps below the effective floor or bucket counts above #[code maxBucketCount] (emits a warning).
			tr
				td allowSensitiveBucket
				td boolean
				td Explicit opt-in to allow range bucketing on high-sensitivity fields.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>

