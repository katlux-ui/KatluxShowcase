import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import IconPage from '~/pages/components/icon.vue'
import KIcon from '#toolkit/components/KIcon/KIcon.global.vue'

describe('Icon Component Page (apps/showcase/pages/components/icon.vue)', () => {
  it('should render icon page and mount icons interactively', async () => {
    const wrapper = mount(IconPage, {
      global: {
        components: {
          KIcon
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('Icon')

    const icons = wrapper.findAllComponents(KIcon)
    expect(icons.length).toBeGreaterThan(0)
  })
})

