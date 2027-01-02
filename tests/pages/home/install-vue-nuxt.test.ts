import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import InstallPage from '~/pages/home/install.vue'
import PresettingIndexPage from '~/pages/presetting/index.vue'
import BlocksIndexPage from '~/pages/blocks/index.vue'
import ProvidersIndexPage from '~/pages/providers/index.vue'
import DevelopersI18nPage from '~/pages/developers/i18n.vue'
import HomeIndexPage from '~/pages/index.vue'

const stubs = {
	NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
	KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
	KPanel: {
		template: '<div class="k-panel-stub"><div v-if="$slots.header" class="k-panel-header"><slot name="header" /></div><slot /></div>'
	},
	KAccordion: { template: '<div class="k-accordion-stub"><slot /></div>' },
	KAccordionItem: { props: ['title', 'isOpen'], template: '<div class="k-accordion-item-stub"><slot /></div>' },
	KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
	KTabItem: {
		props: ['title', 'isOpen'],
		template: '<div class="k-tab-item-stub" :data-title="title"><slot /></div>'
	},
	CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
	KButton: { template: '<button class="k-button-stub"><slot /></button>' },
	KIcon: { template: '<span class="k-icon-stub"></span>' },
	KatluxLogo: { template: '<span class="k-logo-stub"></span>' }
}

describe('Unified Vue 3 & Nuxt 3 Showcase Documentation', () => {
	it('presents Vue 3 (Vite) and Nuxt 3 (SSR) as equal top-level tabs on /home/install with compatibility matrix', () => {
		const wrapper = mount(InstallPage, { global: { stubs } })
		const tabTitles = wrapper.findAll('.k-tab-item-stub').map(n => n.attributes('data-title'))
		expect(tabTitles).toContain('Vue 3 (Vite)')
		expect(tabTitles).toContain('Nuxt 3 (SSR)')
		expect(tabTitles.indexOf('Vue 3 (Vite)')).toBeLessThan(tabTitles.indexOf('Nuxt 3 (SSR)'))

		const text = wrapper.text()
		// Vue 3 (Vite) setup
		expect(text).toContain('vite.config.ts')
		expect(text).toContain('katlux(')
		expect(text).toContain('main.ts')
		expect(text).toContain('createKatlux(')
		expect(text).toContain('tsconfig.json')
		expect(text).toContain('src/katlux-auto-imports.d.ts')
		expect(text).toContain('vue-router')
		expect(text).toContain('vue-i18n')

		// Nuxt 3 & shared/server-side compatibility
		expect(text).toContain('nuxt.config.ts')
		expect(text).toContain('app.config.ts')
		expect(text).toContain('useKatluxPreset()')
		expect(text).toContain('RouterLink')
		expect(text).toContain('NuxtLink')
		expect(text).toContain('KBaseLink')
		expect(text).toContain('Nitro')
		expect(text).toContain('SSR: true')
		expect(text).toContain('CServerSessionCache')
		expect(text).toContain('CApplicationCache')
		expect(text).toContain('CNodeCryptoEncryptionProvider')
		expect(text).toContain('HttpOnly')
	})

	it('presents equal Vue 3 / Nuxt 3 setup guidance across home, presetting, blocks, providers, and i18n pages', () => {
		const homeText = mount(HomeIndexPage, { global: { stubs } }).text()
		expect(homeText).toContain('Vue 3')
		expect(homeText).toContain('Nuxt 3')
		expect(homeText).toContain('createKatlux')

		const presettingText = mount(PresettingIndexPage, { global: { stubs } }).text()
		expect(presettingText).toContain('createKatlux')
		expect(presettingText).toContain('useKatluxPreset()')
		expect(presettingText).not.toContain('useTemplate()')

		const blocksText = mount(BlocksIndexPage, { global: { stubs } }).text()
		expect(blocksText).toContain('createKatlux')
		expect(blocksText).toContain('@katlux/block-charts/vite')

		const providersText = mount(ProvidersIndexPage, { global: { stubs } }).text()
		expect(providersText).toContain('createKatlux')
		expect(providersText).toContain('CServerSessionCache')

		const i18nText = mount(DevelopersI18nPage, { global: { stubs } }).text()
		expect(i18nText).toContain('vue-i18n')
		expect(i18nText).toContain('createKatlux')
	})

	it('contains zero stale /home/vue-setup links, no internal task IDs, and no secondary-port phrasing', () => {
		const docFiles = [
			'apps/showcase/assets/data/navigation.json',
			'apps/showcase/pages/home/install.vue',
			'apps/showcase/pages/home/getting-started.vue',
			'apps/showcase/pages/index.vue',
			'apps/showcase/pages/home/why-katlux.vue',
			'apps/showcase/pages/presetting/index.vue',
			'apps/showcase/pages/presetting/starting/creating.vue',
			'apps/showcase/pages/blocks/index.vue',
			'apps/showcase/pages/providers/index.vue',
			'apps/showcase/pages/providers/types/IDataProviderOptions.vue',
			'apps/showcase/pages/providers/data/flat-server-side.vue',
			'apps/showcase/pages/providers/data/tree-server-side.vue',
			'apps/showcase/pages/providers/data/flat-api-server-side.vue',
			'apps/showcase/pages/providers/data/tree-api-server-side.vue',
			'apps/showcase/pages/providers/cache/index.vue',
			'apps/showcase/pages/providers/cache/server-side/session.vue',
			'apps/showcase/pages/providers/cache/server-side/application.vue',
			'apps/showcase/pages/providers/cache/client-side/cookie.vue',
			'apps/showcase/pages/providers/classes/CNodeCryptoEncryptionProvider.vue',
			'apps/showcase/pages/developers/i18n.vue',
			'apps/showcase/pages/developers/presets.vue',
			'apps/showcase/pages/developers/toolkit.vue',
			'apps/showcase/pages/developers/index.vue'
		]

		const forbiddenId = /\b(?:TASK|BUG|DEBT|RFC)-\d+\b|todo\/tasks\/(?:TASK|BUG|DEBT|RFC)-|todo\/archive\//
		for (const file of docFiles) {
			const content = readFileSync(resolve(process.cwd(), file), 'utf8')
			expect(content, `Forbidden internal reference in ${file}`).not.toMatch(forbiddenId)
			expect(content, `Stale /home/vue-setup reference in ${file}`).not.toContain('/home/vue-setup')
			expect(content, `Secondary-port phrasing in ${file}`).not.toMatch(/standalone Vue 3/i)
		}
	})
})
