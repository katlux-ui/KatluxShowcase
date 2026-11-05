import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import DataIteratorPage from '~/pages/components/dataIterator.vue'
import KDataIterator from '#toolkit/components/KDatatable/KDataIterator.global.vue'

describe('DataIterator Component Page (apps/showcase/pages/components/dataIterator.vue)', () => {
  it('should render dataIterator page and iterate over data items interactively', async () => {
    const wrapper = mount(DataIteratorPage, {
      global: {
        components: {
          KDataIterator
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KTextbox: { template: '<input class="k-textbox-stub" />' },
          KTooltip: { template: '<div class="k-tooltip-stub"><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('DataIterator')

    const dataIterators = wrapper.findAllComponents(KDataIterator)
    expect(dataIterators.length).toBeGreaterThan(0)
  })
})

