import { describe, it, expect, beforeEach, vi } from 'vitest'
import { CServerSessionCache } from '../../services/CacheProvider/CServerSessionCache'

describe('CServerSessionCache branch coverage', () => {
	let cache: CServerSessionCache

	beforeEach(() => {
		;(CServerSessionCache as any).storage?.clear?.()
		cache = CServerSessionCache.getInstance()
		vi.restoreAllMocks()
	})

	it('handles remove, removeByPrefix (session, allSessions, no_session, payload), and getRemainingTime', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const ctx: any = {
			event: { node: { req: { headers: { cookie: 'katlux_session=sess-1' } } } },
			payload: { data: { 'cache:p_1': 1, 'cache:other': 2 } }
		}

		await cache.set('p_1', 'v1', 5000, ctx)
		await cache.set('p_2', 'v2', 5000, ctx)
		await cache.set('keep', 'v3', 5000, ctx)

		expect(await cache.getRemainingTime('p_1', ctx)).toBeGreaterThan(0)
		expect(await cache.getRemainingTime('missing', ctx)).toBeNull()
		expect(await cache.getRemainingTime('p_1', { event: { node: { req: { headers: { cookie: 'katlux_session=other-sess' } } } } })).toBeNull()

		// remove
		await cache.remove('p_1', ctx)
		expect(await cache.get('p_1', ctx)).toBeNull()
		expect(ctx.payload.data['cache:p_1']).toBeUndefined()

		// removeByPrefix without session
		await cache.removeByPrefix('p_')
		expect(warnSpy).toHaveBeenCalled()

		// removeByPrefix with session
		await cache.removeByPrefix('p_', ctx)
		expect(await cache.get('p_2', ctx)).toBeNull()
		expect(await cache.get('keep', ctx)).toBe('v3')

		// removeByPrefix with allSessions
		await cache.removeByPrefix('keep', { allSessions: true })
		expect(await cache.get('keep', ctx)).toBeNull()

		// cleanupExpired removes expired entries and empty sessions
		await cache.set('exp_1', 'old', -100, ctx)
		await cache.cleanupExpired()
		expect(await cache.get('exp_1', ctx)).toBeNull()
	})
})

