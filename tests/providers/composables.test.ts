import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { RequestProvider, RequestProviderRegistry, CFlatClientDataProvider } from '@katlux/providers'
import { useRequestProvider } from '#toolkit/composables/useRequestProvider'
import { useUnregisterProvider } from '#toolkit/composables/useUnregisterProvider'

describe('Katlux Provider Vue Composables', () => {
	beforeEach(() => {
		RequestProviderRegistry.clear()
	})

	describe('useRequestProvider', () => {
		it('registers provider with specified tags on component mount', () => {
			const provider = new RequestProvider()

			const TestComponent = defineComponent({
				setup() {
					useRequestProvider(provider, ['invoices', 'customers'])
					return {}
				},
				template: '<div>Test</div>'
			})

			const wrapper = mount(TestComponent)

			expect(RequestProviderRegistry.getEntries()).toHaveLength(1)
			expect(RequestProviderRegistry.getEntries()[0].tags).toEqual(['invoices', 'customers'])
			wrapper.unmount()
		})

		it('automatically unregisters provider from registry on component unmount', () => {
			const provider = new RequestProvider()

			const TestComponent = defineComponent({
				setup() {
					useRequestProvider(provider, ['invoices'])
					return {}
				},
				template: '<div>Test</div>'
			})

			const wrapper = mount(TestComponent)
			expect(RequestProviderRegistry.getEntries()).toHaveLength(1)

			wrapper.unmount()
			expect(RequestProviderRegistry.getEntries()).toHaveLength(0)
		})

		it('works seamlessly with ADataProvider implementations like CFlatClientDataProvider', () => {
			const clientDP = new CFlatClientDataProvider()

			const TestComponent = defineComponent({
				setup() {
					useRequestProvider(clientDP as any, ['orders'])
					return {}
				},
				template: '<div>Data Provider Test</div>'
			})

			const wrapper = mount(TestComponent)
			expect(RequestProviderRegistry.getEntries()).toHaveLength(1)
			expect(RequestProviderRegistry.getEntries()[0].tags).toEqual(['orders'])

			wrapper.unmount()
			expect(RequestProviderRegistry.getEntries()).toHaveLength(0)
		})

		it('updates tags if composable is initialized with new tags on the same provider', () => {
			const provider = new RequestProvider()

			const TestComponent = defineComponent({
				setup() {
					useRequestProvider(provider, ['tagA'])
					useRequestProvider(provider, ['tagA', 'tagB'])
					return {}
				},
				template: '<div>Tag Update Test</div>'
			})

			const wrapper = mount(TestComponent)
			expect(RequestProviderRegistry.getEntries()).toHaveLength(1)
			expect(RequestProviderRegistry.getEntries()[0].tags).toEqual(['tagA', 'tagB'])
			wrapper.unmount()
		})
	})

	describe('useUnregisterProvider', () => {
		it('explicitly unregisters a provider mid-lifecycle', () => {
			const provider = new RequestProvider()

			const TestComponent = defineComponent({
				setup() {
					useRequestProvider(provider, ['invoices'])

					const optOut = () => {
						useUnregisterProvider(provider)
					}

					return { optOut }
				},
				template: '<button @click="optOut">Opt Out</button>'
			})

			const wrapper = mount(TestComponent)
			expect(RequestProviderRegistry.getEntries()).toHaveLength(1)

			// Trigger explicit unregistration
			wrapper.find('button').trigger('click')
			expect(RequestProviderRegistry.getEntries()).toHaveLength(0)

			wrapper.unmount()
		})
	})
})
