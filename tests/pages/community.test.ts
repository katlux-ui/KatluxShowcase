import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import CommunityPage from '~/pages/community.vue'

describe('Community Page (apps/showcase/pages/community.vue)', () => {
  it('should render community page component correctly', () => {
    const wrapper = mount(CommunityPage, {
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
