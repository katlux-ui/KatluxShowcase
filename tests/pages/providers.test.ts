import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ProvidersIndexPage from '~/pages/providers/index.vue'

describe('Providers Index Page (apps/showcase/pages/providers/index.vue)', () => {
  it('should render providers index page component correctly', () => {
    const wrapper = mount(ProvidersIndexPage, {
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' }
        }
      }
    })

    expect(wrapper.exists()).toBe(true)
  })
})
