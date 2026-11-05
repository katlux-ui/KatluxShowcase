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
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('BulkActions')

    const bulkactions = wrapper.findAllComponents(KBulkActions)
    expect(bulkactions.length).toBeGreaterThan(0)
  })
})
