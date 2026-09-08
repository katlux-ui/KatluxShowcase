import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ValidationPage from '~/pages/directives/validation/index.vue'

describe('Directives Validation Page (apps/showcase/pages/directives/validation/index.vue)', () => {
  it('should render validation showcase page correctly', () => {
    const wrapper = mount(ValidationPage, {
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KTextbox: { template: '<div class="k-textbox-stub"><input :value="modelValue" /></div>', props: ['modelValue', 'validation', 'validationText'] },
          KMaskTextbox: { template: '<div class="k-masktextbox-stub"><input :value="modelValue" /></div>', props: ['modelValue', 'validation', 'validationText'] },
          KTextarea: { template: '<div class="k-textarea-stub"><textarea :value="modelValue" /></div>', props: ['modelValue', 'validation', 'validationText'] },
          KCombobox: { template: '<div class="k-combobox-stub"></div>', props: ['modelValue', 'validation', 'validationText'] },
          KRadiobox: { template: '<div class="k-radiobox-stub"><slot /></div>', props: ['modelValue', 'validation', 'validationText'] },
          KCheckbox: { template: '<div class="k-checkbox-stub"><slot name="label" /><slot /></div>', props: ['modelValue', 'validation', 'validationText'] },
          KDatePicker: { template: '<div class="k-datepicker-stub"></div>', props: ['modelValue', 'validation', 'validationText'] },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KAlert: { template: '<div class="k-alert-stub"><slot /></div>', props: ['type', 'title'] },
          KIcon: { template: '<span class="k-icon-stub"></span>' }
        }
      }
    })

    expect(wrapper.exists()).toBe(true)
    expect(wrapper.find('h1').text()).toBe('Form Validation')
  })
})
