import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import RadioboxPage from '~/pages/components/radiobox.vue'
import KRadiobox from '#toolkit/components/KRadiobox/KRadiobox.global.vue'

describe('Radiobox Component Page (apps/showcase/pages/components/radiobox.vue)', () => {
  it('should render radiobox page and handle radio selection interactively', async () => {
    const wrapper = mount(RadioboxPage, {
      global: {
        components: {
          KRadiobox
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          KCombobox: { template: '<div class="k-combobox-stub"></div>' },
          KTextbox: { template: '<div class="k-textbox-stub"></div>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const radioboxes = wrapper.findAllComponents(KRadiobox)
    expect(radioboxes.length).toBeGreaterThanOrEqual(3)

    // Initial selected state
    expect(wrapper.text()).toContain('Selected: radio1')

    // Click second radio option
    await radioboxes[1].find('label.KRadiobox').trigger('click')
    expect(wrapper.text()).toContain('Selected: radio2')

    // Disabled radio option rejects click / cannot change selection
    const disabledRadio = radioboxes[2]
    expect(disabledRadio.find('input[type="radio"]').attributes('disabled')).toBeDefined()
    await disabledRadio.find('label.KRadiobox').trigger('click')
    expect(wrapper.text()).toContain('Selected: radio2')
  })
})

