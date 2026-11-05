import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import PaginationPage from '~/pages/components/pagination.vue'
import KPagination from '#toolkit/components/KPagination/KPagination.global.vue'

describe('Pagination Component Page (apps/showcase/pages/components/pagination.vue)', () => {
  it('should render pagination page and mount pagination component interactively', async () => {
    const wrapper = mount(PaginationPage, {
      global: {
        components: {
          KPagination
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('Pagination')

    const paginations = wrapper.findAllComponents(KPagination)
    expect(paginations.length).toBeGreaterThan(0)
  })
})
