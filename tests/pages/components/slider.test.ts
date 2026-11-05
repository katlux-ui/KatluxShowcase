import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import SliderPage from '~/pages/components/slider.vue'
import KSlider from '#toolkit/components/KSlider/KSlider.global.vue'

describe('Slider Component Page (apps/showcase/pages/components/slider.vue)', () => {
  it('should render slider page and mount slider component interactively', async () => {
    const wrapper = mount(SliderPage, {
      global: {
        components: {
          KSlider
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
    expect(wrapper.find('h1').text()).toContain('Slider')

    const sliders = wrapper.findAllComponents(KSlider)
    expect(sliders.length).toBeGreaterThan(0)
  })
})

