import type { H3Event } from 'h3'
import type { TServerRequestEvent } from '../types'

export interface ICacheContextLike {
	event?: TServerRequestEvent
	node?: { req?: { headers?: Record<string, string | string[] | undefined> }; res?: unknown }
	ssrContext?: {
		event?: TServerRequestEvent
		payload?: { data?: Record<string, unknown> }
	}
	payload?: { data?: Record<string, unknown> }
	sessionId?: string
	allSessions?: boolean
}

export function asCacheContext(context: unknown): ICacheContextLike | null {
	return context && typeof context === 'object' ? (context as ICacheContextLike) : null
}

export function extractCacheEvent(context: unknown): H3Event | null {
	const ctx = asCacheContext(context)
	if (!ctx) return null
	const raw = ctx.event ?? ctx.ssrContext?.event ?? (ctx.node ? ctx : null)
	return raw ? (raw as H3Event) : null
}

export function extractCachePayloadData(context: unknown): Record<string, unknown> | undefined {
	const ctx = asCacheContext(context)
	return ctx?.payload?.data ?? ctx?.ssrContext?.payload?.data
}
