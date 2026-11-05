import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import HourSelectPage from '~/pages/components/hourselect.vue'
import KHourSelect from '#toolkit/components/KHourSelect/KHourSelect.global.vue'

describe('HourSelect Component Page (apps/showcase/pages/components/hourselect.vue)', () => {
  it('should render hourselect page and mount hour select interactively', async () => {
    const wrapper = mount(HourSelectPage, {
      global: {
        components: {
          KHourSelect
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
    expect(wrapper.find('h1').text()).toContain('HourSelect')

    const hourSelects = wrapper.findAllComponents(KHourSelect)
    expect(hourSelects.length).toBeGreaterThan(0)
  })
})

