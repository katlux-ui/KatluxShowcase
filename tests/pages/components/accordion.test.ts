import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import AccordionPage from '~/pages/components/accordion.vue'
import KAccordion from '#toolkit/components/KAccordion/KAccordion.global.vue'
import KAccordionItem from '#toolkit/components/KAccordion/KAccordionItem.global.vue'

describe('Accordion Component Page (apps/showcase/pages/components/accordion.vue)', () => {
  it('should render accordion page structure and interactively toggle items', async () => {
    const wrapper = mount(AccordionPage, {
      global: {
        components: {
          KAccordion,
          KAccordionItem
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' }
        }
      }
    })

    // Find real KAccordionItem components
    const accordionItems = wrapper.findAllComponents(KAccordionItem)
    expect(accordionItems.length).toBeGreaterThanOrEqual(6)

    // Section 1 is open by default (:isOpen="true") in basic accordion
    expect(accordionItems[0].text()).toContain('first accordion section content')

    // Click Section 2 header to expand it
    const section2Header = accordionItems[1].find('.accordion-item__header')
    expect(section2Header.exists()).toBe(true)
    await section2Header.trigger('click')
    expect(accordionItems[1].text()).toContain('second accordion section')

    // Controlled accordion interaction with v-model
    expect(wrapper.text()).toContain('Currently Open Panel: general')

    const securityItem = accordionItems.find((item) => item.props('title') === 'Security & Access')
    expect(securityItem).toBeDefined()
    const securityHeader = securityItem!.find('.accordion-item__header')
    expect(securityHeader.exists()).toBe(true)
    await securityHeader.trigger('click')
    expect(wrapper.text()).toContain('Currently Open Panel: Security & Access')
  })
})

