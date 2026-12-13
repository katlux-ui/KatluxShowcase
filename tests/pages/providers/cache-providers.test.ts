import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { allowExpectedWarnings } from '../../setup'
import { CMemoryCache, CLocalStorageCache, CCookieCache, CApplicationCache } from '@katlux/providers'
import CacheProviderDemo from '~/components/CacheProviderDemo.vue'
import CacheIndexPage from '~/pages/providers/cache/index.vue'
import MemoryCachePage from '~/pages/providers/cache/client-side/memory.vue'
import LocalStorageCachePage from '~/pages/providers/cache/client-side/localstorage.vue'
import IndexedDBCachePage from '~/pages/providers/cache/client-side/indexeddb.vue'
import CookieCachePage from '~/pages/providers/cache/client-side/cookie.vue'
import SessionCachePage from '~/pages/providers/cache/server-side/session.vue'
import ApplicationCachePage from '~/pages/providers/cache/server-side/application.vue'
import cacheDemoHandler from '~/server/api/cache-demo.get'

const globalStubs = {
	KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
	KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
	ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
	CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
	KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
	KPanel: { template: '<div class="KPanel k-panel-stub"><slot name="header" /><slot /></div>' },
	KLoader: { template: '<span class="k-loader-stub"></span>' },
	NuxtLink: { template: '<a><slot /></a>' },
	CacheProviderDemo
}

describe('CacheProviderDemo & /providers/cache/* Showcase Pages', () => {
	let seq = 0
	const fetchMock = vi.fn()

	beforeEach(async () => {
		seq = 0
		fetchMock.mockReset()
		fetchMock.mockImplementation(async (_url: string, opts?: { query?: Record<string, any> }) => {
			seq += 1
			const query = opts?.query || {}
			return {
				hit: false,
				busted: query.bust === '1',
				cleared: query.clear === '1',
				key: query.key || 'demo_cache_key',
				strategy: query.strategy || 'Memory',
				storageTarget: 'Source Endpoint',
				durationMs: 0.42,
				remainingTtlMs: 30000,
				payload: query.clear === '1' ? null : { seq, strategy: query.strategy, key: query.key }
			}
		})
		;(globalThis as any).$fetch = fetchMock
		await CMemoryCache.getInstance().remove('users_list_page_1')
		await CLocalStorageCache.getInstance().remove('app_products_cache')
		await CCookieCache.getInstance().remove('user_session_pref')
		CApplicationCache.clear()
	})

	afterEach(() => {
		delete (globalThis as any).$fetch
	})

	it('caches first source fetch in Memory and serves repeat Fetch Data without network calls', async () => {
		const wrapper = mount(CacheProviderDemo, {
			props: {
				strategy: 'Memory',
				storageTarget: 'In-Memory Map',
				cacheKey: 'users_list_page_1'
			},
			global: { stubs: globalStubs }
		})

		await flushPromises()
		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(wrapper.text()).toContain('In-Memory Map')
		expect(wrapper.text()).toContain('users_list_page_1')
		expect(wrapper.find('.result-panel').attributes('data-status')).toBe('source')

		// Repeat Fetch Data within TTL should hit Memory cache without calling $fetch
		const fetchBtn = wrapper.findAll('button').find(b => b.text().includes('Fetch Data'))
		expect(fetchBtn).toBeDefined()
		await fetchBtn!.trigger('click')
		await flushPromises()

		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(wrapper.find('.result-panel').attributes('data-status')).toBe('hit')
		expect(wrapper.text()).toContain('Cache Hit')

		// Hard Refresh (Bust Cache) clears cached entry and dispatches a live network request
		const bustBtn = wrapper.findAll('button').find(b => b.text().includes('Hard Refresh (Bust Cache)'))
		expect(bustBtn).toBeDefined()
		await bustBtn!.trigger('click')
		await flushPromises()

		expect(fetchMock).toHaveBeenCalledTimes(2)
		expect(wrapper.find('.result-panel').attributes('data-status')).toBe('busted')
		expect(wrapper.text()).toContain('Cleared cached entries')
		expect(wrapper.text()).toContain('live network request')

		// Clear Cache removes the cached entry
		const clearBtn = wrapper.findAll('button').find(b => b.text().includes('Clear Cache'))
		expect(clearBtn).toBeDefined()
		await clearBtn!.trigger('click')
		await flushPromises()

		expect(wrapper.find('.result-panel').attributes('data-status')).toBe('cleared')
		expect(await CMemoryCache.getInstance().get('users_list_page_1')).toBeNull()
	})

	it('persists and retrieves cache hits in LocalStorage and Cookie providers', async () => {
		const lsWrapper = mount(CacheProviderDemo, {
			props: {
				strategy: 'LocalStorage',
				storageTarget: 'LocalStorage',
				cacheKey: 'app_products_cache'
			},
			global: { stubs: globalStubs }
		})
		await flushPromises()
		expect(fetchMock).toHaveBeenCalledTimes(1)
		await lsWrapper.findAll('button').find(b => b.text().includes('Fetch Data'))!.trigger('click')
		await flushPromises()
		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(lsWrapper.find('.result-panel').attributes('data-status')).toBe('hit')

		fetchMock.mockClear()
		const cookieWrapper = mount(CacheProviderDemo, {
			props: {
				strategy: 'Cookie',
				storageTarget: 'Browser Cookie',
				cacheKey: 'user_session_pref'
			},
			global: { stubs: globalStubs }
		})
		await flushPromises()
		expect(fetchMock).toHaveBeenCalledTimes(1)
		await cookieWrapper.findAll('button').find(b => b.text().includes('Fetch Data'))!.trigger('click')
		await flushPromises()
		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(cookieWrapper.find('.result-panel').attributes('data-status')).toBe('hit')
	})

	it('handles server-side Session and Application strategies via /api/cache-demo', async () => {
		let serverHits = 0
		fetchMock.mockImplementation(async (_url: string, opts?: { query?: Record<string, any> }) => {
			const q = opts?.query || {}
			if (q.clear === '1') {
				serverHits = 0
				return { hit: false, busted: false, cleared: true, key: q.key, strategy: q.strategy, storageTarget: 'SessionStorage (Server Session)', durationMs: 0, remainingTtlMs: null, payload: null }
			}
			if (q.bust === '1') {
				serverHits = 0
			}
			serverHits += 1
			const isHit = serverHits > 1 && q.bust !== '1'
			return {
				hit: isHit,
				busted: q.bust === '1',
				cleared: false,
				key: q.key,
				strategy: q.strategy,
				storageTarget: 'SessionStorage (Server Session)',
				durationMs: 0.12,
				remainingTtlMs: 29500,
				payload: { step: 2 }
			}
		})

		const wrapper = mount(CacheProviderDemo, {
			props: {
				strategy: 'ServerSession',
				storageTarget: 'SessionStorage (Server Session)',
				cacheKey: 'wizard_step_data'
			},
			global: { stubs: globalStubs }
		})
		await flushPromises()
		expect(wrapper.find('.result-panel').attributes('data-status')).toBe('source')

		await wrapper.findAll('button').find(b => b.text().includes('Fetch Data'))!.trigger('click')
		await flushPromises()
		expect(wrapper.find('.result-panel').attributes('data-status')).toBe('hit')
		expect(wrapper.text()).toContain('SessionStorage')
		expect(wrapper.text()).toContain('wizard_step_data')

		await wrapper.findAll('button').find(b => b.text().includes('Hard Refresh (Bust Cache)'))!.trigger('click')
		await flushPromises()
		expect(wrapper.find('.result-panel').attributes('data-status')).toBe('busted')
	})

	it('Nitro /api/cache-demo handler caches, hits, busts, and clears Application strategy', async () => {
		const res1 = await (cacheDemoHandler as any)({ node: {}, query: { strategy: 'Application', key: 'global_catalog_cache' } })
		expect(res1.hit).toBe(false)
		expect(res1.payload.requestSeq).toBe(1)

		const res2 = await (cacheDemoHandler as any)({ node: {}, query: { strategy: 'Application', key: 'global_catalog_cache' } })
		expect(res2.hit).toBe(true)
		expect(res2.payload.requestSeq).toBe(1)

		const resBust = await (cacheDemoHandler as any)({ node: {}, query: { strategy: 'Application', key: 'global_catalog_cache', bust: '1' } })
		expect(resBust.hit).toBe(false)
		expect(resBust.busted).toBe(true)
		expect(resBust.payload.requestSeq).toBe(2)

		const resClear = await (cacheDemoHandler as any)({ node: {}, query: { strategy: 'Application', key: 'global_catalog_cache', clear: '1' } })
		expect(resClear.cleared).toBe(true)
		expect(await CApplicationCache.getInstance().get('global_catalog_cache', { node: {} })).toBeNull()
	})

	it('renders all /providers/cache/* pages with expected strategy metadata', async () => {
		allowExpectedWarnings()
		const cases = [
			{ comp: CacheIndexPage, text: 'Cache Providers' },
			{ comp: MemoryCachePage, text: 'users_list_page_1' },
			{ comp: LocalStorageCachePage, text: 'app_products_cache' },
			{ comp: IndexedDBCachePage, text: 'large_dataset_store' },
			{ comp: CookieCachePage, text: 'user_session_pref' },
			{ comp: SessionCachePage, text: 'wizard_step_data' },
			{ comp: ApplicationCachePage, text: 'global_catalog_cache' }
		]

		for (const item of cases) {
			const wrapper = mount(item.comp, { global: { stubs: globalStubs } })
			await flushPromises()
			expect(wrapper.text()).toContain(item.text)
		}
	})
})
