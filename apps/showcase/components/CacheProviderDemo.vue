<template lang="pug">
KPanel.cache-demo-panel
	template(#header) Interactive {{ strategyLabel }} Cache Demo
	p.api-description(v-if="description") {{ description }}

	.cache-meta-grid
		.cache-meta-item
			span.meta-label Storage Target
			strong.meta-value {{ storageTarget }}
		.cache-meta-item
			span.meta-label Cache Key
			code.meta-value {{ cacheKey }}
		.cache-meta-item
			span.meta-label TTL Remaining
			span.meta-value {{ formattedTtl }}
		.cache-meta-item
			span.meta-label Response Time
			span.meta-value {{ formattedDuration }}
		.cache-meta-item
			span.meta-label Network Requests
			span.meta-value {{ networkRequests }}
		.cache-meta-item
			span.meta-label Cache Hits
			span.meta-value {{ cacheHits }}

	KGrid.cache-actions(gap="sm" wrap="wrap" align="center")
		KButton.cache-action-btn(type="primary" size="small" :disabled="loading" @click="fetchData") Fetch Data
		KButton(type="warning" size="small" :disabled="loading" @click="hardRefresh") Hard Refresh (Bust Cache)
		KButton(type="light" size="small" :disabled="loading" @click="clearCache") Clear Cache
		KLoader(v-if="loading" :loading="true" size="small")

	.result-panel(role="status" aria-live="polite" :data-status="cacheStatus")
		.result-status
			span.status-badge(:class="`status-${cacheStatus}`") {{ statusBadgeLabel }}
			span.status-text {{ statusMessage }}
		p.result-error(v-if="errorMessage") {{ errorMessage }}
		pre.result-payload(v-if="cachedPayload") {{ JSON.stringify(cachedPayload, null, 2) }}
</template>

<script lang="ts" setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'

type CacheDemoStrategy = 'Memory' | 'LocalStorage' | 'IndexedDB' | 'Cookie' | 'ServerSession' | 'Application'

interface ICacheDemoResponse {
	hit: boolean
	busted: boolean
	cleared: boolean
	key: string
	strategy: string
	storageTarget: string
	durationMs: number
	remainingTtlMs: number | null
	payload: unknown
}

const props = withDefaults(defineProps<{
	strategy: CacheDemoStrategy
	storageTarget: string
	cacheKey: string
	ttlMs?: number
	description?: string
}>(), {
	ttlMs: 30_000,
	description: ''
})

type TClientCacheProvider =
	| ReturnType<typeof CMemoryCache.getInstance>
	| ReturnType<typeof CLocalStorageCache.getInstance>
	| ReturnType<typeof CIndexedDBCache.getInstance>
	| ReturnType<typeof CCookieCache.getInstance>

const CLIENT_PROVIDER_RESOLVERS: Record<string, () => TClientCacheProvider> = {
	Memory: () => CMemoryCache.getInstance(),
	LocalStorage: () => CLocalStorageCache.getInstance(),
	IndexedDB: () => CIndexedDBCache.getInstance(),
	Cookie: () => CCookieCache.getInstance()
}

const isServerStrategy = computed(() => props.strategy === 'ServerSession' || props.strategy === 'Application')
const strategyLabel = computed(() => (props.strategy === 'ServerSession' ? 'Session' : props.strategy))

const loading = ref(false)
const cacheStatus = ref<'idle' | 'source' | 'hit' | 'busted' | 'cleared'>('idle')
const statusMessage = ref(`Ready to query "${props.cacheKey}" via ${props.storageTarget}.`)
const responseTimeMs = ref<number | null>(null)
const networkRequests = ref(0)
const cacheHits = ref(0)
const remainingTtlMs = ref<number | null>(null)
const cachedPayload = ref<unknown>(null)
const errorMessage = ref<string | null>(null)

let initPromise: Promise<void> | null = null
let ttlTimer: ReturnType<typeof setInterval> | null = null

const formattedTtl = computed(() => {
	if (remainingTtlMs.value === null || remainingTtlMs.value <= 0) return 'Expired / Empty'
	return `${(remainingTtlMs.value / 1000).toFixed(1)}s`
})

const formattedDuration = computed(() => {
	if (responseTimeMs.value === null) return '—'
	if (responseTimeMs.value < 5) return `${responseTimeMs.value.toFixed(2)} ms (< 5ms)`
	return `${responseTimeMs.value.toFixed(2)} ms`
})

const statusBadgeLabel = computed(() => {
	switch (cacheStatus.value) {
		case 'hit':
			return 'Cache Hit'
		case 'source':
			return 'Source Fetch'
		case 'busted':
			return 'Cache Cleared & Re-fetched'
		case 'cleared':
			return 'Cache Cleared'
		default:
			return 'Idle'
	}
})

function getClientProvider(): TClientCacheProvider | null {
	const resolver = CLIENT_PROVIDER_RESOLVERS[props.strategy]
	return resolver ? resolver() : null
}

async function syncClientTtl(provider: TClientCacheProvider | null) {
	if (!provider || typeof provider.getRemainingTime !== 'function') return
	remainingTtlMs.value = await provider.getRemainingTime(props.cacheKey)
}

async function fetchFromSourceEndpoint(bust = false): Promise<ICacheDemoResponse> {
	networkRequests.value += 1
	return await $fetch<ICacheDemoResponse>('/api/cache-demo', {
		query: {
			strategy: props.strategy,
			key: props.cacheKey,
			ttl: props.ttlMs,
			...(bust ? { bust: '1' } : {})
		}
	})
}

async function executeFetch() {
	loading.value = true
	errorMessage.value = null
	try {
		if (isServerStrategy.value) {
			const res = await $fetch<ICacheDemoResponse>('/api/cache-demo', {
				query: {
					strategy: props.strategy,
					key: props.cacheKey,
					ttl: props.ttlMs
				}
			})
			responseTimeMs.value = res.durationMs
			remainingTtlMs.value = res.remainingTtlMs
			cachedPayload.value = res.payload
			if (res.hit) {
				cacheHits.value += 1
				cacheStatus.value = 'hit'
				statusMessage.value = `Cache Hit: retrieved directly from ${props.storageTarget} without upstream re-fetch.`
			} else {
				networkRequests.value += 1
				cacheStatus.value = 'source'
				statusMessage.value = `Written to ${props.storageTarget} under key "${props.cacheKey}".`
			}
			return
		}

		const provider = getClientProvider()
		if (!provider) return

		const t0 = performance.now()
		const existing = await provider.get(props.cacheKey)
		if (existing !== null) {
			const elapsed = Number((performance.now() - t0).toFixed(2))
			cacheHits.value += 1
			cacheStatus.value = 'hit'
			responseTimeMs.value = elapsed
			cachedPayload.value = existing
			await syncClientTtl(provider)
			statusMessage.value = `Cache Hit: retrieved directly from ${props.storageTarget} without a network request.`
			return
		}

		const res = await fetchFromSourceEndpoint(false)
		await provider.set(props.cacheKey, res.payload, props.ttlMs)
		responseTimeMs.value = Number((performance.now() - t0).toFixed(2))
		cacheStatus.value = 'source'
		cachedPayload.value = res.payload
		await syncClientTtl(provider)
		statusMessage.value = `Written to ${props.storageTarget} under key "${props.cacheKey}".`
	} catch (err) {
		errorMessage.value = err instanceof Error ? err.message : 'Cache operation failed.'
	} finally {
		loading.value = false
	}
}

async function fetchData() {
	if (initPromise) {
		await initPromise
	}
	await executeFetch()
}

async function hardRefresh() {
	if (initPromise) {
		await initPromise
	}
	loading.value = true
	errorMessage.value = null
	try {
		if (isServerStrategy.value) {
			const res = await fetchFromSourceEndpoint(true)
			responseTimeMs.value = res.durationMs
			remainingTtlMs.value = res.remainingTtlMs
			cachedPayload.value = res.payload
			cacheStatus.value = 'busted'
			statusMessage.value = `Cleared cached entries for "${props.cacheKey}" and dispatched a live network request to re-fetch.`
			return
		}

		const provider = getClientProvider()
		if (!provider) return

		await provider.remove(props.cacheKey)
		const t0 = performance.now()
		const res = await fetchFromSourceEndpoint(true)
		await provider.set(props.cacheKey, res.payload, props.ttlMs)
		responseTimeMs.value = Number((performance.now() - t0).toFixed(2))
		cachedPayload.value = res.payload
		await syncClientTtl(provider)
		cacheStatus.value = 'busted'
		statusMessage.value = `Cleared cached entries for "${props.cacheKey}" and dispatched a live network request to re-fetch.`
	} catch (err) {
		errorMessage.value = err instanceof Error ? err.message : 'Cache refresh failed.'
	} finally {
		loading.value = false
	}
}

async function clearCache() {
	if (initPromise) {
		await initPromise
	}
	loading.value = true
	errorMessage.value = null
	try {
		if (isServerStrategy.value) {
			await $fetch<ICacheDemoResponse>('/api/cache-demo', {
				query: {
					strategy: props.strategy,
					key: props.cacheKey,
					clear: '1'
				}
			})
		} else {
			const provider = getClientProvider()
			if (provider) {
				await provider.remove(props.cacheKey)
			}
		}
		cachedPayload.value = null
		remainingTtlMs.value = null
		responseTimeMs.value = null
		cacheStatus.value = 'cleared'
		statusMessage.value = `Cleared cached entries for "${props.cacheKey}".`
	} catch (err) {
		errorMessage.value = err instanceof Error ? err.message : 'Failed to clear cache.'
	} finally {
		loading.value = false
	}
}

onMounted(() => {
	initPromise = executeFetch().finally(() => {
		initPromise = null
	})

	ttlTimer = setInterval(() => {
		if (remainingTtlMs.value !== null && remainingTtlMs.value > 0) {
			remainingTtlMs.value = Math.max(0, remainingTtlMs.value - 500)
		}
	}, 500)
})

onUnmounted(() => {
	if (ttlTimer) {
		clearInterval(ttlTimer)
		ttlTimer = null
	}
})
</script>

<style lang="scss" scoped>
.cache-demo-panel {
	width: 100%;
}

.cache-meta-grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
	gap: var(--gap-sm, 0.75rem);
	margin-bottom: var(--gap-md, 1rem);
	padding: var(--gap-sm, 0.75rem);
	border: 1px solid var(--border-color-light, #e5e7eb);
	border-radius: var(--border-radius-md, 8px);
	background-color: var(--background-color-medium, rgba(0, 0, 0, 0.02));
}

.cache-meta-item {
	display: flex;
	flex-direction: column;
	gap: 0.25rem;
}

.meta-label {
	font-size: 0.75rem;
	text-transform: uppercase;
	letter-spacing: 0.04em;
	color: var(--font-color-secondary, #6b7280);
}

.meta-value {
	font-size: 0.9rem;
	color: var(--font-color-heading, #111827);
	word-break: break-word;
}

.cache-actions {
	margin-bottom: var(--gap-md, 1rem);
}

.result-panel {
	padding: var(--gap-md, 1rem);
	border: 1px solid var(--border-color-light, #e5e7eb);
	border-radius: var(--border-radius-md, 8px);
	background-color: var(--background-color-light, #ffffff);
}

.result-status {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--gap-sm, 0.5rem);
	margin-bottom: var(--gap-sm, 0.5rem);
}

.status-badge {
	display: inline-block;
	padding: 0.15rem 0.5rem;
	border-radius: var(--border-radius-sm, 4px);
	font-size: 0.75rem;
	font-weight: 600;
	background-color: var(--neutral-200, #e5e7eb);
	color: var(--font-color-heading, #111827);

	&.status-hit {
		background-color: var(--success-100, #dcfce7);
		color: var(--success-700, #15803d);
	}

	&.status-source {
		background-color: var(--primary-100, #dbeafe);
		color: var(--primary-700, #1d4ed8);
	}

	&.status-busted,
	&.status-cleared {
		background-color: var(--warning-100, #fef3c7);
		color: var(--warning-700, #b45309);
	}
}

.status-text {
	font-size: 0.9rem;
	color: var(--font-color-primary, #111827);
}

.result-error {
	color: var(--danger-500, #ef4444);
	font-size: 0.875rem;
	margin: 0.5rem 0;
}

.result-payload {
	margin: 0.5rem 0 0;
	padding: var(--gap-sm, 0.75rem);
	border-radius: var(--border-radius-sm, 6px);
	background-color: var(--background-color-medium, rgba(0, 0, 0, 0.04));
	font-size: 0.8rem;
	overflow-x: auto;
}
</style>

