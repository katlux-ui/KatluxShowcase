import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import KMultiTabs from '#toolkit/components/KMultiTabs/KMultiTabs.global.vue'
import KTabs from '#toolkit/components/KTabs/KTabs.global.vue'
import KTabItem from '#toolkit/components/KTabs/KTabItem.global.vue'

describe('KMultiTabs Component (Toolkit Unit Tests)', () => {
	it('renders empty fallback state when no tabs are present in a group', () => {
		const wrapper = mount(KMultiTabs, {
			props: {
				modelValue: [
					{ id: 'group-1', tabs: [] }
				]
			},
			slots: {
				empty: '<div class="custom-empty">No active editor panes</div>'
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.custom-empty').text()).toBe('No active editor panes')
	})

	it('renders multiple split tab groups and tab contents', () => {
		const sampleGroups = [
			{
				id: 'left-pane',
				tabs: [
					{ id: 'doc-1', title: 'Document 1.md', isOpen: true },
					{ id: 'doc-2', title: 'Document 2.md', isOpen: false }
				]
			},
			{
				id: 'right-pane',
				tabs: [
					{ id: 'preview-1', title: 'Preview Pane', isOpen: true }
				]
			}
		]

		const wrapper = mount(KMultiTabs, {
			props: {
				modelValue: sampleGroups
			},
			slots: {
				'doc-1': '<div class="doc-1-body">Doc 1 content</div>',
				'preview-1': '<div class="preview-1-body">Preview content</div>'
			},
			global: {
				components: { KTabs, KTabItem }
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.text()).toContain('Document 1.md')
		expect(wrapper.text()).toContain('Preview Pane')
	})

	describe('Keyboard Interaction', () => {
		it('navigates tabs within a pane via ArrowRight, ArrowLeft, Home, and End with cyclic wrap and focus transfer', async () => {
			const wrapper = mount(KMultiTabs, {
				attachTo: document.body,
				props: {
					modelValue: [
						{
							id: 'editor-pane',
							tabs: [
								{ id: 'tab-a', title: 'Alpha.ts', isOpen: true },
								{ id: 'tab-b', title: 'Beta.ts', isOpen: false },
								{ id: 'tab-c', title: 'Gamma.ts', isOpen: false }
							]
						}
					]
				},
				slots: {
					'tab-a': '<div class="pane-a">Alpha Content</div>',
					'tab-b': '<div class="pane-b">Beta Content</div>',
					'tab-c': '<div class="pane-c">Gamma Content</div>'
				},
				global: {
					components: { KTabs, KTabItem }
				}
			})

			const tabs = wrapper.findAll('[role="tab"]')
			expect(tabs).toHaveLength(3)
			expect(tabs.map(t => t.attributes('aria-selected'))).toEqual(['true', 'false', 'false'])
			expect(tabs.map(t => t.attributes('tabindex'))).toEqual(['0', '-1', '-1'])

			;(tabs[0].element as HTMLElement).focus()
			await tabs[0].trigger('keydown', { key: 'ArrowRight' })
			await nextTick()
			expect(tabs.map(t => t.attributes('aria-selected'))).toEqual(['false', 'true', 'false'])
			expect(tabs.map(t => t.attributes('tabindex'))).toEqual(['-1', '0', '-1'])
			expect(document.activeElement).toBe(tabs[1].element)
			expect(wrapper.find('.pane-b').isVisible()).toBe(true)

			await tabs[1].trigger('keydown', { key: 'ArrowRight' })
			await nextTick()
			expect(tabs[2].attributes('aria-selected')).toBe('true')
			expect(document.activeElement).toBe(tabs[2].element)

			// Cyclic wrap forward from last tab to first
			await tabs[2].trigger('keydown', { key: 'ArrowRight' })
			await nextTick()
			expect(tabs[0].attributes('aria-selected')).toBe('true')
			expect(document.activeElement).toBe(tabs[0].element)

			// Cyclic wrap backward from first tab to last
			await tabs[0].trigger('keydown', { key: 'ArrowLeft' })
			await nextTick()
			expect(tabs[2].attributes('aria-selected')).toBe('true')
			expect(document.activeElement).toBe(tabs[2].element)

			// Home jumps to first tab; End jumps to last tab
			await tabs[2].trigger('keydown', { key: 'Home' })
			await nextTick()
			expect(tabs[0].attributes('aria-selected')).toBe('true')
			expect(document.activeElement).toBe(tabs[0].element)

			await tabs[0].trigger('keydown', { key: 'End' })
			await nextTick()
			expect(tabs[2].attributes('aria-selected')).toBe('true')
			expect(document.activeElement).toBe(tabs[2].element)

			wrapper.unmount()
		})

		it('isolates keyboard navigation to the active split pane without affecting sibling panes', async () => {
			const wrapper = mount(KMultiTabs, {
				attachTo: document.body,
				props: {
					modelValue: [
						{
							id: 'left-pane',
							tabs: [
								{ id: 'left-1', title: 'Left 1', isOpen: true },
								{ id: 'left-2', title: 'Left 2', isOpen: false }
							]
						},
						{
							id: 'right-pane',
							tabs: [
								{ id: 'right-1', title: 'Right 1', isOpen: true },
								{ id: 'right-2', title: 'Right 2', isOpen: false }
							]
						}
					]
				},
				global: {
					components: { KTabs, KTabItem }
				}
			})

			const panes = wrapper.findAll('.k-multi-tabs-pane')
			expect(panes).toHaveLength(2)

			const leftTabs = panes[0].findAll('[role="tab"]')
			const rightTabs = panes[1].findAll('[role="tab"]')

			await leftTabs[0].trigger('keydown', { key: 'ArrowRight' })
			await nextTick()

			expect(leftTabs.map(t => t.attributes('aria-selected'))).toEqual(['false', 'true'])
			expect(document.activeElement).toBe(leftTabs[1].element)
			expect(rightTabs.map(t => t.attributes('aria-selected'))).toEqual(['true', 'false'])

			await rightTabs[0].trigger('keydown', { key: 'End' })
			await nextTick()

			expect(rightTabs.map(t => t.attributes('aria-selected'))).toEqual(['false', 'true'])
			expect(document.activeElement).toBe(rightTabs[1].element)
			expect(leftTabs.map(t => t.attributes('aria-selected'))).toEqual(['false', 'true'])

			wrapper.unmount()
		})

		it('ignores unrelated keys and single-tab navigation requests', async () => {
			const singlePaneWrapper = mount(KMultiTabs, {
				props: {
					modelValue: [
						{
							id: 'single-pane',
							tabs: [{ id: 'only-tab', title: 'Only Tab', isOpen: true }]
						}
					]
				},
				global: {
					components: { KTabs, KTabItem }
				}
			})

			const onlyTab = singlePaneWrapper.find('[role="tab"]')
			for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
				await onlyTab.trigger('keydown', { key })
			}
			await nextTick()
			expect(onlyTab.attributes('aria-selected')).toBe('true')

			const multiTabWrapper = mount(KMultiTabs, {
				props: {
					modelValue: [
						{
							id: 'pane-1',
							tabs: [
								{ id: 't1', title: 'Tab 1', isOpen: true },
								{ id: 't2', title: 'Tab 2', isOpen: false }
							]
						}
					]
				},
				global: {
					components: { KTabs, KTabItem }
				}
			})

			const tabs = multiTabWrapper.findAll('[role="tab"]')
			for (const key of ['Enter', ' ', 'Escape']) {
				await tabs[0].trigger('keydown', { key })
			}
			await nextTick()
			expect(tabs[0].attributes('aria-selected')).toBe('true')
			expect(tabs[1].attributes('aria-selected')).toBe('false')
		})
	})
})

