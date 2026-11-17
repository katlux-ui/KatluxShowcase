import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import LoaderPage from '~/pages/components/loader.vue'
import KLoader from '#toolkit/components/KLoader/KLoader.global.vue'

describe('Loader Component Page (apps/showcase/pages/components/loader.vue)', () => {
  it('should render loader page and mount loader component interactively', async () => {
    const wrapper = mount(LoaderPage, {
      global: {
        components: {
          KLoader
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

    const loaders = wrapper.findAllComponents(KLoader)
    expect(loaders.length).toBeGreaterThanOrEqual(4)

    // Overlay loader is initially not loading and displays status label when triggered
    const overlayLoader = loaders[0]
    expect(overlayLoader.classes()).not.toContain('is-loading')
    expect(overlayLoader.props('label')).toBe('Fetching records...')

    // Click toggle button to trigger loading state
    const toggleBtn = wrapper.find('button')
    await toggleBtn.trigger('click')
    expect(overlayLoader.classes()).toContain('is-loading')
    expect(overlayLoader.classes()).toContain('is-overlay')
    expect(overlayLoader.find('.KLoader__label').text()).toBe('Fetching records...')

    // Verify size class mapping on sized loaders without labels
    const largeLoader = loaders.find((l) => l.props('size') === 'large')
    expect(largeLoader).toBeDefined()
    expect(largeLoader!.classes()).toContain('is-large')
    expect(largeLoader!.find('.KLoader__label').exists()).toBe(false)
  })
})

