import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import WhyKatluxPage from '~/pages/home/why-katlux.vue'

const globalStubs = {
  NuxtLink: {
    props: ['to'],
    template: '<a :href="to"><slot /></a>'
  },
  KatluxLogo: { template: '<span class="katlux-logo-stub"></span>' },
  KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
  KPanel: { template: '<section class="k-panel-stub"><slot name="header" /><slot /><slot name="footer" /></section>' },
  KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
  KTabItem: {
    props: ['title', 'value'],
    template: '<div class="k-tab-item-stub" :data-tab-title="title"><slot /></div>'
  },
  KButton: {
    props: ['href', 'type', 'size'],
    template: '<a v-if="href" :href="href" class="k-button-stub"><slot /></a><button v-else class="k-button-stub"><slot /></button>'
  },
  CodeBlock: {
    props: ['lang'],
    template: '<div class="code-block-stub" :data-lang="lang"><slot /></div>'
  }
}

describe('Why Katlux Page (apps/showcase/pages/home/why-katlux.vue)', () => {
  it('renders the hero heading and five core architectural pillars', () => {
    const wrapper = mount(WhyKatluxPage, {
      global: { stubs: globalStubs }
    })

    expect(wrapper.find('h1.hero-title').text()).toBe('Why Katlux')
    expect(wrapper.text()).toContain('Across modern web development')

    const pillarTitles = wrapper.findAll('.pillar-title').map(node => node.text())
    expect(pillarTitles).toEqual([
      'AI-Native, Context-Lean Engineering',
      'Stacked Runtime Presets & White-Labeling',
      'Unified ADataProvider & 7-Tier Caching',
      'Native Zero-Dependency E2EE & Search',
      'Cohesive Zero-Boilerplate DX & Blocks'
    ])
  })

  it('renders side-by-side manual glue code vs Katlux comparisons and capability matrix', () => {
    const wrapper = mount(WhyKatluxPage, {
      global: { stubs: globalStubs }
    })

    expect(wrapper.text()).toContain('Manual Glue Code vs. With Katlux')
    expect(wrapper.findAll('.code-block-stub').length).toBeGreaterThanOrEqual(4)

    const matrixRows = wrapper.findAll('.capability-table tbody tr')
    expect(matrixRows.length).toBe(6)
    expect(wrapper.text()).toContain('Stitched DIY Web Stack')
    expect(wrapper.text()).toContain('Unified Katlux Stack')
  })

  it('exposes deep links to core showcase sections and avoids fixed AI token numbers', () => {
    const wrapper = mount(WhyKatluxPage, {
      global: { stubs: globalStubs }
    })

    const hrefs = wrapper.findAll('a[href]').map(a => a.attributes('href'))
    for (const expectedHref of [
      '/home/getting-started',
      '/home/install',
      '/presetting',
      '/providers',
      '/providers/request/encryption',
      '/blocks',
      '/mcp'
    ]) {
      expect(hrefs).toContain(expectedHref)
    }

    const pageText = wrapper.text()
    expect(pageText).not.toMatch(/\b\d+k\+?\s+tokens\b/i)
    expect(pageText).not.toMatch(/\b\d+\s*[–-]\s*\d+\s+tokens\b/i)
    expect(pageText).not.toMatch(/mostly\s+vue\/nuxt/i)
  })
})
