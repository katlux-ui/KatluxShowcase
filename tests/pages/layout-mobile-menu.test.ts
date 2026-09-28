import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import DefaultLayout from '../../apps/showcase/layouts/default.vue'
import KLayout from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KLayout/KLayout.vue'

describe('Showcase Default Layout - Mobile Section Menu', () => {
	beforeEach(() => {
		;(globalThis as any).useRoute = () => ({
			path: '/components/datatable',
			query: {},
			params: {}
		})
	})

	it('renders mobile section bar with section badge and active label', async () => {
		const wrapper = mount(DefaultLayout, {
			global: {
				components: {
					KLayout
				},
				stubs: {
					AppHeader: { template: '<header class="app-header-stub">Header</header>' },
					AppFooter: { template: '<footer class="app-footer-stub">Footer</footer>' },
					KIcon: { template: '<span class="k-icon-stub" />' },
					NuxtLink: {
						props: ['to'],
						template: '<a :href="to" class="nuxt-link-stub"><slot /></a>'
					}
				}
			}
		})

		expect(wrapper.exists()).toBe(true)
		
		// Mobile bar exists
		const mobileBar = wrapper.find('.sidebar-mobile-bar')
		expect(mobileBar.exists()).toBe(true)

		// Section badge shows Components
		const badge = wrapper.find('.sidebar-mobile-badge .badge-text')
		expect(badge.exists()).toBe(true)
		expect(badge.text()).toBe('Components')

		// Active label shows Datatable
		const activeLabel = wrapper.find('.sidebar-active-label')
		expect(activeLabel.exists()).toBe(true)
		expect(activeLabel.text()).toBe('Datatable')
	})

	it('toggles mobile menu when sidebar-mobile-bar is clicked', async () => {
		const wrapper = mount(DefaultLayout, {
			global: {
				components: {
					KLayout
				},
				stubs: {
					AppHeader: { template: '<header>Header</header>' },
					AppFooter: { template: '<footer>Footer</footer>' },
					KIcon: { template: '<span class="k-icon-stub" />' },
					NuxtLink: {
						props: ['to'],
						template: '<a :href="to"><slot /></a>'
					}
				}
			}
		})

		const treeNav = wrapper.find('.tree-nav')
		expect(treeNav.classes()).not.toContain('is-mobile-open')

		// Click to open
		await wrapper.find('.sidebar-mobile-bar').trigger('click')
		expect(wrapper.find('.tree-nav').classes()).toContain('is-mobile-open')

		// Backdrop appears
		const backdrop = wrapper.find('.sidebar-mobile-backdrop')
		expect(backdrop.exists()).toBe(true)

		// Click backdrop to close
		await backdrop.trigger('click')
		expect(wrapper.find('.tree-nav').classes()).not.toContain('is-mobile-open')
	})

	it('filters items in mobile search box when query is typed', async () => {
		const wrapper = mount(DefaultLayout, {
			global: {
				components: {
					KLayout
				},
				stubs: {
					AppHeader: { template: '<header>Header</header>' },
					AppFooter: { template: '<footer>Footer</footer>' },
					KIcon: { template: '<span class="k-icon-stub" />' },
					NuxtLink: {
						props: ['to'],
						template: '<a :href="to"><slot /></a>'
					}
				}
			}
		})

		// Open mobile menu
		await wrapper.find('.sidebar-mobile-bar').trigger('click')

		// Type query into search input
		const searchInput = wrapper.find('.mobile-search-input')
		expect(searchInput.exists()).toBe(true)

		await searchInput.setValue('data')

		// Search results should be visible
		const searchResults = wrapper.find('.search-results-list')
		expect(searchResults.exists()).toBe(true)
		
		const links = searchResults.findAll('.search-result-link')
		expect(links.length).toBeGreaterThan(0)
		expect(links.some(l => l.text().includes('Datatable'))).toBe(true)
	})
})
