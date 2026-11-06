import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import CheckboxPage from '~/pages/components/checkbox.vue'
import KCheckbox from '#toolkit/components/KCheckbox/KCheckbox.global.vue'

describe('Checkbox Component Page (apps/showcase/pages/components/checkbox.vue)', () => {
  it('should render checkbox page and toggle checkboxes interactively', async () => {
    const wrapper = mount(CheckboxPage, {
      global: {
        components: {
          KCheckbox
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
          KButton: { template: '<button class="k-button-stub" @click="$emit(\'click\')"><slot /></button>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const checkboxes = wrapper.findAllComponents(KCheckbox)
    expect(checkboxes.length).toBe(5)

    // Initial indeterminate state readout
    expect(wrapper.text()).toContain('State: Indeterminate (-)')

    // Interactive toggle of first checkbox
    const firstCheckboxInput = checkboxes[0].find('input[type="checkbox"]')
    expect((firstCheckboxInput.element as HTMLInputElement).checked).toBe(false)
    await firstCheckboxInput.setValue(true)
    expect((firstCheckboxInput.element as HTMLInputElement).checked).toBe(true)

    // Disabled checkbox state verification
    const disabledCheckboxInput = checkboxes[2].find('input[type="checkbox"]')
    expect(disabledCheckboxInput.attributes('disabled')).toBeDefined()

    // Tri-state checkbox toggle
    const triStateInput = checkboxes[4].find('input[type="checkbox"]')
    await triStateInput.trigger('change')
    expect(wrapper.text()).toContain('State: Checked (✓)')

    // Reset button interaction resets state back to indeterminate
    const resetButton = wrapper.find('.indeterminate-controls button')
    expect(resetButton.exists()).toBe(true)
    await resetButton.trigger('click')
    expect(wrapper.text()).toContain('State: Indeterminate (-)')
  })
})

