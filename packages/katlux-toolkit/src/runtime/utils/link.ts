import { getCurrentInstance, type Component } from 'vue'
import type { IResolveLinkOptions } from '@katlux/toolkit/types'

/**
 * Returns true when the given URL string points to an external origin or non-route protocol.
 */
export function isExternalUrl(url: string | undefined | null): boolean {
	if (!url || typeof url !== 'string') return false
	const trimmed = url.trim()
	if (!trimmed) return false
	return (
		/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(trimmed) ||
		/^(?:mailto:|tel:|sms:|data:|blob:|javascript:)/i.test(trimmed)
	)
}

function isRenderableComponent(entry: unknown): boolean {
	if (!entry) return false
	if (typeof entry === 'function') return true
	if (typeof entry === 'object') {
		const comp = entry as { render?: unknown; setup?: unknown; template?: unknown; __asyncLoader?: unknown }
		return Boolean(comp.render || comp.setup || comp.template || comp.__asyncLoader)
	}
	return false
}

/**
 * Resolves the appropriate link component for internal routes vs external URLs:
 * - Returns `'a'` for external URLs, `external: true`, or router-less Vue 3 apps.
 * - Returns an explicit `override` component when supplied via context.
 * - Prefers registered `NuxtLink`, then `RouterLink` (without triggering Vue resolution warnings).
 */
export function resolveLinkComponent(options?: IResolveLinkOptions): Component | string {
	const target = typeof options?.to === 'string' ? options.to : options?.href
	if (options?.external || isExternalUrl(target)) {
		return 'a'
	}

	if (options?.override) {
		return options.override
	}

	const instance = getCurrentInstance()
	const registered = instance?.appContext?.components
	if (registered) {
		const nuxtLink = registered.NuxtLink || registered['nuxt-link']
		if (isRenderableComponent(nuxtLink)) return nuxtLink as Component

		const routerLink = registered.RouterLink || registered['router-link']
		if (isRenderableComponent(routerLink)) return routerLink as Component
	}

	return 'a'
}
