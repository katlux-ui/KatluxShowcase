import { describe, it, expect, beforeAll } from 'vitest'
import { mount } from '@vue/test-utils'
import ModalPage from '~/pages/components/modal.vue'
import KModal from '#toolkit/components/KModal/KModal.global.vue'

describe('Modal Component Page (apps/showcase/pages/components/modal.vue)', () => {
  beforeAll(() => {
    if (typeof HTMLDialogElement !== 'undefined') {
      HTMLDialogElement.prototype.showModal = HTMLDialogElement.prototype.showModal || function (this: HTMLDialogElement) { this.open = true }
      HTMLDialogElement.prototype.close = HTMLDialogElement.prototype.close || function (this: HTMLDialogElement) { this.open = false }
    }
  })

  it('should render modal page and handle modal visibility interactively', async () => {
    const wrapper = mount(ModalPage, {
      global: {
        components: {
          KModal
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /><slot name="footer" /></div>' },
          KButton: { template: '<button class="k-button-stub" @click="$emit(\'click\')"><slot /></button>' },
          KCheckbox: { template: '<div class="k-checkbox-stub"><slot name="label" /></div>' },
          KCombobox: { template: '<div class="k-combobox-stub"></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const modals = wrapper.findAllComponents(KModal)
    expect(modals.length).toBeGreaterThan(0)

    const firstModal = modals[0]
    expect(firstModal.find('dialog').attributes('open')).toBeUndefined()

    // Find and click the "Open Modal" trigger button
    const openBtn = wrapper.findAll('button').find((b) => b.text().includes('Open Modal'))
    expect(openBtn).toBeDefined()
    await openBtn!.trigger('click')

    // Modal dialog is opened
    expect(firstModal.find('dialog').element.open).toBe(true)
    expect(firstModal.text()).toContain('Example Modal')
    expect(firstModal.text()).toContain('You can put any content here!')

    // Click the Cancel button inside modal footer
    const cancelBtn = firstModal.findAll('button').find((b) => b.text().includes('Cancel'))
    expect(cancelBtn).toBeDefined()
    await cancelBtn!.trigger('click')

    // Modal dialog is closed
    expect(firstModal.find('dialog').element.open).toBe(false)
  })
})

