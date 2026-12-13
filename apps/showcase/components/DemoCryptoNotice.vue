<template lang="pug">
.demo-crypto-notice(role="note" aria-label="Demo encryption security notice")
	.notice-title
		strong ⚠️ Production Security Notice
	p.notice-body(v-if="mode === 'server'")
		| This demo uses an in-memory demo key shared with the mock Nitro endpoint (#[code /api/encryptedDataList]) for demonstration purposes only.
		| Never hardcode keys or store symmetric secrets in #[code runtimeConfig.public] in production — always obtain keys dynamically from authenticated sessions or KMS.
	p.notice-body(v-else)
		| This demo uses an ephemeral key lazily generated in browser memory via #[code useDemoCrypto()].
		| In-memory demo keys are strictly for interactive showcase demos and must NEVER be used in production — obtain keys dynamically from authenticated sessions, KMS, or secure key agreement.
</template>

<script lang="ts" setup>
withDefaults(defineProps<{
	mode?: 'client' | 'server'
}>(), {
	mode: 'client',
})
</script>

<style lang="scss" scoped>
.demo-crypto-notice {
	background: rgba(217, 119, 6, 0.08);
	border: 1px solid rgba(217, 119, 6, 0.3);
	border-radius: var(--border-radius-md, 8px);
	padding: 10px 14px;
	margin-bottom: 12px;
	color: var(--font-color-primary, #1e293b);
	font-size: 0.85rem;
	line-height: 1.45;
}

.notice-title {
	color: var(--yellow-900);
	margin-bottom: 4px;
	font-size: 0.875rem;
}

.notice-body {
	margin: 0;

	code {
		background: rgba(217, 119, 6, 0.14);
		padding: 1px 5px;
		border-radius: 4px;
		font-size: 0.8rem;
	}
}
</style>

