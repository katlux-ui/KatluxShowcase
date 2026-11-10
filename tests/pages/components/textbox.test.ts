import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TextboxPage from '~/pages/components/textbox.vue'
import KTextbox from '#toolkit/components/KTextbox/KTextbox.global.vue'

describe('Textbox Component Page (apps/showcase/pages/components/textbox.vue)', () => {
  it('should render textbox page and update text input interactively', async () => {
    const wrapper = mount(TextboxPage, {
      global: {
        components: {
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

    const textboxes = wrapper.findAllComponents(KTextbox)
    expect(textboxes.length).toBeGreaterThanOrEqual(4)

    // Interactive input on first textbox and reactive value readout
    const input0 = textboxes[0].find('input')
    await input0.setValue('Hello Katlux')
    expect(wrapper.text()).toContain('Value: Hello Katlux')

    // Initial value and clear button on second textbox
    expect(wrapper.text()).toContain('Value: Clear me!')
    const clearBtn = textboxes[1].find('.closeIcon')
    if (clearBtn.exists()) {
      await clearBtn.trigger('click')
      expect(textboxes[1].find('input').element.value).toBe('')
    }

    // Number input validation reaction
    const numInput = textboxes[3].find('input[type="number"]')
    await numInput.setValue('150')
    expect(wrapper.text()).toContain('Value cannot be greater than 100')
    await numInput.setValue('50')
    expect(wrapper.text()).toContain('Value is within range')
  })
})

