import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import DropdownPage from '~/pages/components/dropdown.vue'
import KDropdown from '#toolkit/components/KDropdown/KDropdown.global.vue'

describe('Dropdown Component Page (apps/showcase/pages/components/dropdown.vue)', () => {
  it('should render dropdown page and trigger dropdown actions interactively', async () => {
    const wrapper = mount(DropdownPage, {
      global: {
        components: {
          KDropdown
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KButton: { template: '<button class="k-button-stub" @click="$emit(\'click\')"><slot /></button>' },
          KModal: { template: '<div class="k-modal-stub"><slot name="header" /><slot name="content" /><slot name="footer" /></div>' },
          KDatePicker: { template: '<div class="k-datepicker-stub"></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const dropdown = wrapper.findComponent(KDropdown)
    expect(dropdown.exists()).toBe(true)

    // Initially closed
    expect(dropdown.props('isOpen')).toBe(false)

    // Interactive toggle via activator button
    const openBtn = wrapper.find('button')
    await openBtn.trigger('click')
    expect(dropdown.props('isOpen')).toBe(true)

    // Interactive close via dropdown event
    await dropdown.vm.$emit('update:isOpen', false)
    expect(dropdown.props('isOpen')).toBe(false)
  })
})

