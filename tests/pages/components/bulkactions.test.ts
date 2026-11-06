import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import BulkActionsPage from '~/pages/components/bulkactions.vue'
import KBulkActions from '#toolkit/components/KBulkActions/KBulkActions.global.vue'

describe('BulkActions Component Page (apps/showcase/pages/components/bulkactions.vue)', () => {
  it('should render bulkactions page and mount bulkactions component interactively', async () => {
    const wrapper = mount(BulkActionsPage, {
      global: {
        components: {
          KBulkActions
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KCombobox: { template: '<div class="k-combobox-stub"></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const bulkactions = wrapper.findAllComponents(KBulkActions)
    expect(bulkactions.length).toBeGreaterThanOrEqual(2)

    // Initial state: 2 items selected by default
    expect(wrapper.text()).toContain('Currently Selected: 2 / 5 items')

    // Click button to clear selection
    const toggleBtn = wrapper.find('.controls button')
    expect(toggleBtn.exists()).toBe(true)
    await toggleBtn.trigger('click')
    expect(wrapper.text()).toContain('Currently Selected: 0 / 5 items')

    // Click button again to select 3 items
    await toggleBtn.trigger('click')
    expect(wrapper.text()).toContain('Currently Selected: 3 / 5 items')
  })
})
