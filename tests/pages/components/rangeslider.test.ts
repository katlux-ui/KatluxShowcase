import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import RangeSliderPage from '~/pages/components/rangeslider.vue'
import KRangeSlider from '#toolkit/components/KRangeSlider/KRangeSlider.global.vue'

describe('RangeSlider Component Page (apps/showcase/pages/components/rangeslider.vue)', () => {
  it('should render rangeslider page and mount range slider component interactively', async () => {
    const wrapper = mount(RangeSliderPage, {
      global: {
        components: {
          KRangeSlider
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
    expect(wrapper.find('h1').text()).toContain('RangeSlider')

    const rangeSliders = wrapper.findAllComponents(KRangeSlider)
    expect(rangeSliders.length).toBeGreaterThan(0)
  })
})

