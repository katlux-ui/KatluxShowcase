<script lang="ts" setup>
import { computed, hasInjectionContext, inject } from 'vue'
import type { KBaseLinkProps } from '@katlux/toolkit/types'
import { KATLUX_CONTEXT_KEY } from '../../composables/useKatluxContext'
import { isExternalUrl, resolveLinkComponent } from '../../utils/link'

const props = withDefaults(defineProps<KBaseLinkProps>(), {
	to: undefined,
	href: undefined,
	target: undefined,
	rel: undefined,
	external: false
})

const ctx = hasInjectionContext() ? inject(KATLUX_CONTEXT_KEY, null) : null
const appLinkComponent = resolveLinkComponent({ override: ctx?.linkComponent ?? null })

const destination = computed(() => props.to ?? props.href)

const resolvedComponent = computed(() => {
	const target = typeof props.to === 'string' ? props.to : props.href
	if (props.external || isExternalUrl(target)) {
		return 'a'
	}
	return appLinkComponent
})

const isNativeAnchor = computed(() => resolvedComponent.value === 'a')

const linkBindings = computed(() => {
	const bindings: Record<string, unknown> = {}
	if (isNativeAnchor.value) {
		if (typeof destination.value === 'string') {
			bindings.href = destination.value
		}
	} else if (destination.value !== undefined) {
		bindings.to = destination.value
	}
	if (props.target) bindings.target = props.target
	if (props.rel) bindings.rel = props.rel
	return bindings
})
</script>

<template lang="pug">
component(:is="resolvedComponent" v-bind="linkBindings")
	slot
</template>
