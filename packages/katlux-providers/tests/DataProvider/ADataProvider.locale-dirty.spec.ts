import { describe, it, expect, afterEach } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'

describe('TASK-098: Runtime provider.locale mutation marks sort/filter dirty and re-sorts', () => {
	const originalUseNuxtApp = (globalThis as any).useNuxtApp

	afterEach(() => {
		if (originalUseNuxtApp === undefined) {
			delete (globalThis as any).useNuxtApp
		} else {
			(globalThis as any).useNuxtApp = originalUseNuxtApp
		}
	})

	it('re-sorts CFlatClientDataProvider when provider.locale is mutated and loadPageData() is called', () => {
		// In 'en-US', 'ä' (or 'ç') sorts near 'a'/'c', whereas in 'sv' 'ä' sorts after 'z'
		const provider = new CFlatClientDataProvider<{ id: number; name: string }>({
			locale: 'en-US',
			sortList: [{ field: 'name', direction: 'asc' }],
			pageSize: 10
		})
		provider.setData([
			{ id: 1, name: 'z' },
			{ id: 2, name: 'ä' },
			{ id: 3, name: 'a' }
		])
		provider.loadPageData()
		expect(provider.pageData.map(r => r.name)).toEqual(['a', 'ä', 'z'])

		// Mutate locale at runtime
		provider.locale = 'sv'
		provider.loadPageData()
		expect(provider.pageData.map(r => r.name)).toEqual(['a', 'z', 'ä'])
	})

	it('re-sorts CFlatClientDataProvider immediately when setLocale() is called', () => {
		const provider = new CFlatClientDataProvider<{ id: number; name: string }>({
			locale: 'en-US',
			sortList: [{ field: 'name', direction: 'asc' }],
			pageSize: 10
		})
		provider.setData([
			{ id: 1, name: 'z' },
			{ id: 2, name: 'ä' },
			{ id: 3, name: 'a' }
		])
		provider.loadPageData()
		expect(provider.pageData.map(r => r.name)).toEqual(['a', 'ä', 'z'])

		provider.setLocale('sv')
		expect(provider.pageData.map(r => r.name)).toEqual(['a', 'z', 'ä'])
	})

	it('invalidates tree sort/filter caches and re-sorts CTreeClientDataProvider on runtime locale change', () => {
		const provider = new CTreeClientDataProvider<{ id: number; parentId: number | null; name: string }>({
			locale: 'en-US',
			sortList: [{ field: 'name', direction: 'asc' }],
			pageSize: 10
		})
		provider.setData([
			{ id: 1, parentId: null, name: 'z' },
			{ id: 2, parentId: null, name: 'ä' },
			{ id: 3, parentId: null, name: 'a' }
		])
		provider.loadPageData()
		expect(provider.pageData.map(r => r.name)).toEqual(['a', 'ä', 'z'])

		provider.setLocale('sv')
		expect(provider.pageData.map(r => r.name)).toEqual(['a', 'z', 'ä'])
	})

	it('falls back to active platform/i18n locale when provider.locale is unset', () => {
		;(globalThis as any).useNuxtApp = () => ({ $i18n: { locale: { value: 'sv' } } })

		const provider = new CFlatClientDataProvider<{ id: number; name: string }>({
			sortList: [{ field: 'name', direction: 'asc' }],
			pageSize: 10
		})
		expect(provider.locale).toBe('sv')

		provider.setData([
			{ id: 1, name: 'z' },
			{ id: 2, name: 'ä' },
			{ id: 3, name: 'a' }
		])
		provider.loadPageData()
		expect(provider.pageData.map(r => r.name)).toEqual(['a', 'z', 'ä'])
	})
})
