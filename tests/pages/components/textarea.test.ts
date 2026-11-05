import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TextareaPage from '~/pages/components/textarea.vue'
import KTextarea from '#toolkit/components/KTextarea/KTextarea.global.vue'

describe('Textarea Component Page (apps/showcase/pages/components/textarea.vue)', () => {
  it('should render textarea page and handle text area input interactively', async () => {
    const wrapper = mount(TextareaPage, {
      global: {
        components: {
          KTextarea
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
    expect(wrapper.find('h1').text()).toContain('Textarea')

    const textareas = wrapper.findAllComponents(KTextarea)
    expect(textareas.length).toBeGreaterThan(0)

    const textarea = textareas[0].find('textarea')
    expect(textarea.element).toBeDefined()
    await textarea.setValue('Multiline text test content')
    expect(textarea.element.value).toBe('Multiline text test content')
  })
})

