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

    const sliders = wrapper.findAllComponents(KSlider)
    expect(sliders.length).toBe(4)

    // Initial values verification
    expect(wrapper.text()).toContain('Value: 50')
    expect(wrapper.text()).toContain('Value: 500')
    expect(wrapper.text()).toContain('Value: 5')
    expect(wrapper.text()).toContain('Disabled')

    // Interactive update of slider 1
    const slider1Input = sliders[0].find('input[type="range"]')
    await slider1Input.setValue('70')
    expect(wrapper.text()).toContain('Value: 70')

    // Verify bounds and step on custom range slider 2
    const slider2Input = sliders[1].find('input[type="range"]')
    expect(slider2Input.attributes('min')).toBe('0')
    expect(slider2Input.attributes('max')).toBe('1000')
    expect(slider2Input.attributes('step')).toBe('10')
    await slider2Input.setValue('800')
    expect(wrapper.text()).toContain('Value: 800')

    // Verify disabled slider state
    const slider4Input = sliders[3].find('input[type="range"]')
    expect(slider4Input.attributes('disabled')).toBeDefined()
    expect(sliders[3].classes()).toContain('disabled')
  })
})

