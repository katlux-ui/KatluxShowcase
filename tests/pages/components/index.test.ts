import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ComponentsIndexPage from '~/pages/components/index.vue'

describe('Components Index Page (apps/showcase/pages/components/index.vue)', () => {
  it('should render components overview page correctly', () => {
    const wrapper = mount(ComponentsIndexPage, {
      global: {
        stubs: {
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('h1').text()).toBe('Components')
    expect(wrapper.find('p').text()).toBe('Select a component from the sidebar to view its documentation and examples.')
  })
})

