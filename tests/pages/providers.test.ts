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

  it('should render request-queue page correctly', async () => {
    const RequestQueuePage = (await import('~/pages/providers/request/request-queue.vue')).default
    const wrapper = mount(RequestQueuePage, {
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' }
        }
      }
    })
    expect(wrapper.exists()).toBe(true)
  })

  it('should render request-provider-registry page correctly', async () => {
    const RegistryPage = (await import('~/pages/providers/request/request-provider-registry.vue')).default
    const wrapper = mount(RegistryPage, {
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' }
        }
      }
    })
    expect(wrapper.exists()).toBe(true)
  })
})
