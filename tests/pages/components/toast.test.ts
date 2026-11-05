import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ToastPage from '~/pages/components/toast.vue'
import KToast from '#toolkit/components/KToast/KToast.global.vue'
import { useToast } from '#toolkit/composables/useToast'

describe('Toast Component Page (apps/showcase/pages/components/toast.vue)', () => {
  it('should render toast page and handle toast notifications interactively', async () => {
    const toast = useToast()
    toast.clear()

    const wrapper = mount(ToastPage, {
      global: {
        components: {
          KToast
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('Toast')

    const toasts = wrapper.findAllComponents(KToast)
    expect(toasts.length).toBeGreaterThan(0)

    // Trigger buttons on page and verify useToast queue receives items
    const buttons = wrapper.findAll('button.k-button-stub')
    expect(buttons.length).toBeGreaterThan(5)

    // Click the first button (Success Toast)
    await buttons[0].trigger('click')
    expect(toast.toasts.value.length).toBe(1)
    expect(toast.toasts.value[0].type).toBe('success')

    // Click Clear All Toasts button
    const clearButton = buttons.find(b => b.text().includes('Clear All Toasts'))
    if (clearButton) {
      await clearButton.trigger('click')
      expect(toast.toasts.value.length).toBe(0)
    }
  })
})
