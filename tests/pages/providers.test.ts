import { describe, it, expect, beforeAll } from 'vitest'
import { mount } from '@vue/test-utils'
import * as Providers from '@katlux/providers'
import ProvidersIndexPage from '~/pages/providers/index.vue'

describe('Providers Index Page (apps/showcase/pages/providers/index.vue)', () => {
  beforeAll(() => {
    Object.assign(globalThis, Providers)
  })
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

  it('should render key-pinning showcase page with meaningful content', async () => {
    const KeyPinningPage = (await import('~/pages/providers/encryption/key-pinning.vue')).default
    const wrapper = mount(KeyPinningPage, {
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KTextbox: { template: '<div class="k-textbox-stub"><slot /></div>' },
          KCombobox: { template: '<div class="k-combobox-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' }
        }
      }
    })
    expect(wrapper.find('h1').text()).toContain('Key Pinning')
    expect(wrapper.find('.api-description').text()).toContain('Trust-On-First-Use')
  })

  it('should render migration showcase page with meaningful content', async () => {
    const MigrationPage = (await import('~/pages/providers/encryption/migration.vue')).default
    const wrapper = mount(MigrationPage, {
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KTextbox: { template: '<div class="k-textbox-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' }
        }
      }
    })
    expect(wrapper.find('h1').text()).toContain('Re-encryption')
    expect(wrapper.find('.api-description').text()).toContain('key rotation')
  })

  it('should render blind-index-search showcase page with meaningful content', async () => {
    const BlindIndexPage = (await import('~/pages/providers/encryption/blind-index-search.vue')).default
    const wrapper = mount(BlindIndexPage, {
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KTextbox: { template: '<div class="k-textbox-stub"><slot /></div>' },
          KCombobox: { template: '<div class="k-combobox-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' }
        }
      }
    })
    expect(wrapper.find('h1').text()).toContain('Blind Index Search')
    expect(wrapper.find('.api-description').text()).toContain('Privacy-preserving')
  })
})
