import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import MaskTextboxPage from '~/pages/components/masktextbox.vue'
import KMaskTextbox from '#toolkit/components/KMaskTextbox/KMaskTextbox.global.vue'
import KTextbox from '#toolkit/components/KTextbox/KTextbox.global.vue'

describe('MaskTextbox Component Page (apps/showcase/pages/components/masktextbox.vue)', () => {
  it('should render masktextbox page and handle masked text input interactively', async () => {
    const wrapper = mount(MaskTextboxPage, {
      global: {
        components: {
          KMaskTextbox,
          KTextbox
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KIcon: { template: '<span class="k-icon-stub" @click="$emit(\'click\', $event)"></span>' },
          KCombobox: { template: '<div class="k-combobox-stub"></div>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const maskInputs = wrapper.findAllComponents(KMaskTextbox)
    expect(maskInputs.length).toBeGreaterThanOrEqual(2)

    // Interactive masked input on phone field
    const phoneInput = maskInputs[0].find('input')
    await phoneInput.setValue('5551234567')
    expect(phoneInput.element.value).toBe('(555) 123-4567')
    expect(wrapper.text()).toContain('5551234567')

    // Interactive input on date mask field
    const dateInput = maskInputs[1].find('input')
    await dateInput.setValue('15082024')
    expect(dateInput.element.value).toBe('15/08/2024')
    expect(wrapper.text()).toContain('15082024')

    // Test clear action on phone input
    const clearBtn = maskInputs[0].find('.closeIcon')
    expect(clearBtn.exists()).toBe(true)
    await clearBtn.trigger('click')
    expect(phoneInput.element.value).toBe('')

    // Test case conversion mask (AAA-AAA transforms lowercase to uppercase)
    const upperInput = maskInputs[6].find('input')
    await upperInput.setValue('abcxyz')
    expect(upperInput.element.value).toBe('ABC-XYZ')
    expect(wrapper.text()).toContain('ABCXYZ')
  })
})

