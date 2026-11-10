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
          KCombobox: { template: '<div class="k-combobox-stub"></div>' },
          KTextbox: { template: '<div class="k-textbox-stub"></div>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const textareas = wrapper.findAllComponents(KTextarea)
    expect(textareas.length).toBe(3)

    // Interactive multi-line input on first textarea and two-way sync
    const textarea0 = textareas[0].find('textarea')
    await textarea0.setValue('Multiline message here\nSecond line')
    expect(textarea0.element.value).toBe('Multiline message here\nSecond line')
    expect((wrapper.vm as any).text1).toBe('Multiline message here\nSecond line')

    // Custom rows attribute and input on second textarea
    const textarea1 = textareas[1].find('textarea')
    expect(textarea1.attributes('rows')).toBe('8')
    await textarea1.setValue('Another note in taller textarea')
    expect(textarea1.element.value).toBe('Another note in taller textarea')
    expect((wrapper.vm as any).text2).toBe('Another note in taller textarea')

    // Validation state feedback verification
    ;(wrapper.vm as any).validState = 'error'
    ;(wrapper.vm as any).validText = 'Invalid multi-line content'
    await wrapper.vm.$nextTick()
    expect(textareas[2].find('textarea').classes()).toContain('is-error')
    expect(textareas[2].find('.validation-text').text()).toBe('Invalid multi-line content')
  })
})

