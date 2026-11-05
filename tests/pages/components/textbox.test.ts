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
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('Textbox')

    const textboxes = wrapper.findAllComponents(KTextbox)
    expect(textboxes.length).toBeGreaterThan(0)

    const input = textboxes[0].find('input')
    expect(input.attributes('type') || input.element).toBeDefined()
    await input.setValue('Katlux Test Input')
    expect(input.element.value).toBe('Katlux Test Input')
  })
})

