import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import PaginationPage from '~/pages/components/pagination.vue'
import KPagination from '#toolkit/components/KPagination/KPagination.global.vue'

describe('Pagination Component Page (apps/showcase/pages/components/pagination.vue)', () => {
  it('should render pagination page and mount pagination component interactively', async () => {
    const wrapper = mount(PaginationPage, {
      global: {
        components: {
          KPagination
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KButton: { template: '<button class="k-button-stub" @click="$emit(\'click\')"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const paginations = wrapper.findAllComponents(KPagination)
    expect(paginations.length).toBeGreaterThanOrEqual(2)

    // Initial standalone page readout
    expect(wrapper.text()).toContain('Active Page:')
    expect(wrapper.find('.values .value').text()).toBe('1')

    // Click next page button
    const nextBtn = paginations[0].find('li.nav-next button')
    expect(nextBtn.exists()).toBe(true)
    await nextBtn.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.values .value').text()).toBe('2')

    // Interactively update page model to 3
    await paginations[0].vm.$emit('update:modelValue', 3)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.values .value').text()).toBe('3')
  })
})
