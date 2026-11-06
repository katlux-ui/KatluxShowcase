import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ButtonPage from '~/pages/components/button.vue'
import KButton from '#toolkit/components/KButton/KButton.global.vue'

describe('Button Component Page (apps/showcase/pages/components/button.vue)', () => {
  it('should render button page and handle button clicks interactively', async () => {
    const wrapper = mount(ButtonPage, {
      global: {
        components: {
          KButton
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

    const buttons = wrapper.findAllComponents(KButton)
    expect(buttons.length).toBeGreaterThan(0)

    // Interactive click on primary button
    const firstBtn = buttons[0]
    await firstBtn.trigger('click')
    expect(firstBtn.emitted('click')).toHaveLength(1)

    // Verify disabled button rejects interaction
    const disabledBtn = buttons.find((b) => b.props('disabled') === true)
    expect(disabledBtn).toBeDefined()
    expect(disabledBtn!.attributes('disabled')).toBeDefined()
    await disabledBtn!.trigger('click')
    expect(disabledBtn!.emitted('click')).toBeUndefined()

    // Verify loading button state
    const loadingBtn = buttons.find((b) => b.props('loading') === true)
    expect(loadingBtn).toBeDefined()
    expect(loadingBtn!.props('loading')).toBe(true)

    // Verify size prop application
    const largeBtn = buttons.find((b) => b.props('size') === 'large')
    expect(largeBtn).toBeDefined()
    expect(largeBtn!.classes()).toContain('large')
  })
})

