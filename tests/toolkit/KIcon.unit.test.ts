import { describe, it, expect } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { mount } from '@vue/test-utils'
import KIcon from '#toolkit/components/KIcon/KIcon.global.vue'

describe('KIcon Component (Toolkit Unit Tests)', () => {
	it('mounts and renders SVG icon by iconname', () => {
		const wrapper = mount(KIcon, {
			props: {
				iconname: 'check',
				width: 24,
				height: 24
			}
		})

		expect(wrapper.exists()).toBe(true)
		const icon = wrapper.find('span.KIcon')
		expect(icon.exists()).toBe(true)
		expect(icon.find('svg').exists()).toBe(true)
		expect(icon.attributes('style')).toContain('width: 24px')
		expect(icon.attributes('style')).toContain('height: 24px')
	})

	it('applies rotation transform when rotate prop is specified', () => {
		const wrapper = mount(KIcon, {
			props: {
				iconname: 'chevron',
				rotate: 90
			}
		})

		const icon = wrapper.find('span.KIcon')
		expect(icon.attributes('style')).toContain('rotate(90deg)')
	})

	it('neutralizes dangerous SVG/HTML vectors identically during SSR rendering and client mount', async () => {
		const vectors = [
			{
				name: 'attribute without space',
				payload: '<svg viewBox="0 0 1 1"onload=alert(1)><path d="M0 0"/></svg>',
				forbidden: ['onload', 'alert('],
				expectedSsr: '<path d="M0 0"/>',
				expectedClient: '<path d="M0 0"></path>'
			},
			{
				name: 'nested tag reconstruction',
				payload: '<svg><scr<script>alert(1)</script>ipt><path d="M0 0"/></svg>',
				forbidden: ['<script'],
				expectedSsr: '<path d="M0 0"/>',
				expectedClient: '<path d="M0 0"></path>'
			},
			{
				name: 'foreignObject embedding',
				payload: '<svg><foreignObject width="10" height="10"><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="alert(1)"/></body></foreignObject><path d="M0 0"/></svg>',
				forbidden: ['foreignObject', 'onerror', '<img'],
				expectedSsr: '<path d="M0 0"/>',
				expectedClient: '<path d="M0 0"></path>'
			},
			{
				name: 'external and javascript use href',
				payload: '<svg><use href="https://evil.com/s.svg#x"/><use xlink:href="javascript:alert(1)"/><use href="#safe"/></svg>',
				forbidden: ['evil.com', 'javascript:'],
				expectedSsr: '<use href="#safe"/>',
				expectedClient: '<use href="#safe"></use>'
			},
			{
				name: 'entity-encoded javascript href',
				payload: '<svg><a href="&#x6A;&#x61;vascript:alert(1)"><path d="M0 0"/></a></svg>',
				forbidden: ['javascript:', 'href='],
				expectedSsr: '<path d="M0 0"/>',
				expectedClient: '<path d="M0 0"></path>'
			}
		]

		for (const { payload, forbidden, expectedSsr, expectedClient } of vectors) {
			const ssrApp = createSSRApp({
				render: () => h(KIcon, { iconname: payload })
			})
			const ssrHtml = await renderToString(ssrApp)
			const wrapper = mount(KIcon, { props: { iconname: payload } })
			const clientHtml = wrapper.find('span.KIcon').html()

			for (const bad of forbidden) {
				expect(ssrHtml.toLowerCase()).not.toContain(bad.toLowerCase())
				expect(clientHtml.toLowerCase()).not.toContain(bad.toLowerCase())
			}
			expect(ssrHtml).toContain(expectedSsr)
			expect(clientHtml).toContain(expectedClient)
		}
	})
})

