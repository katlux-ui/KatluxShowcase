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

    const rangeSliders = wrapper.findAllComponents(KRangeSlider)
    expect(rangeSliders.length).toBe(5)

    // Initial values verification
    expect(wrapper.text()).toContain('Range: [25, 75]')
    expect(wrapper.text()).toContain('Min: 20 | Max: 80')
    expect(wrapper.text()).toContain('Min: 200 | Max: 800')
    expect(wrapper.text()).toContain('Min: 2.5 | Max: 7.5')
    expect(wrapper.text()).toContain('Disabled')

    // Interactive update of tuple model range slider
    const minInput0 = rangeSliders[0].find('input.slider-min')
    await minInput0.setValue('30')
    expect(wrapper.text()).toContain('Range: [30, 75]')

    const maxInput0 = rangeSliders[0].find('input.slider-max')
    await maxInput0.setValue('85')
    expect(wrapper.text()).toContain('Range: [30, 85]')

    // Interactive update of dual-props range slider
    const maxInput1 = rangeSliders[1].find('input.slider-max')
    await maxInput1.setValue('90')
    expect(wrapper.text()).toContain('Min: 20 | Max: 90')

    // Verify disabled range slider state
    expect(rangeSliders[4].classes()).toContain('disabled')
    expect(rangeSliders[4].find('input.slider-min').attributes('disabled')).toBeDefined()
    expect(rangeSliders[4].find('input.slider-max').attributes('disabled')).toBeDefined()
  })
})

