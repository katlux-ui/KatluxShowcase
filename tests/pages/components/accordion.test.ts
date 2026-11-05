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

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('Accordion')

    // Find real KAccordionItem components
    const accordionItems = wrapper.findAllComponents(KAccordionItem)
    expect(accordionItems.length).toBeGreaterThan(0)

    // Section 1 is open by default (:isOpen="true")
    expect(accordionItems[0].text()).toContain('This is the first accordion section content')

    // Click Section 2 header to expand it
    const section2Header = accordionItems[1].find('.accordion-item__header')
    expect(section2Header.text().length).toBeGreaterThan(0)
    await section2Header.trigger('click')
    expect(accordionItems[1].text()).toContain('This is the second accordion section')
  })
})

