import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import PresetStackModal from '~/components/PresetStackModal.vue'
import AppHeader from '~/components/AppHeader.vue'

const KModalStub = {
	props: ['modelValue', 'closeOnOutsideClick'],
	emits: ['update:modelValue'],
	template: `
		<div v-if="modelValue" class="k-modal-stub">
			<div class="k-modal-header"><slot name="header" /></div>
			<div class="k-modal-content"><slot name="content" /></div>
			<div class="k-modal-footer"><slot name="footer" /></div>
		</div>
	`
}

const KButtonStub = {
	props: ['type', 'size', 'disabled'],
	emits: ['click'],
	template: `<button class="k-button-stub" :disabled="disabled" @click="$emit('click', $event)"><slot /></button>`
}

describe('PresetStackModal', () => {
	const availablePresets = [
		{ name: 'Default', value: 'default' },
		{ name: 'Modern', value: 'modern' },
		{ name: 'Dark', value: 'dark' },
		{ name: 'Glassmorphic', value: 'glassmorphic' }
	]

	it('allows adding, reordering, removing, resetting, and applying an arbitrary preset stack', async () => {
		const wrapper = mount(PresetStackModal, {
			props: {
				modelValue: true,
				availablePresets,
				activeStack: ['default']
			},
			global: {
				stubs: {
					KModal: KModalStub,
					KButton: KButtonStub
				}
			}
		})

		expect(wrapper.find('.preview-value').text()).toBe('default')
		// Default is always locked as fallback and not in available presets
		expect(wrapper.find('button[aria-label="Add Default preset"]').exists()).toBe(false)
		expect(wrapper.find('.stack-item.is-fallback .fallback-badge').text()).toBe('Fallback')

		// Add Modern and Dark
		await wrapper.find('button[aria-label="Add Modern preset"]').trigger('click')
		await wrapper.find('button[aria-label="Add Dark preset"]').trigger('click')
		expect(wrapper.find('.preview-value').text()).toBe('modern → dark → default')

		// Move Dark up
		await wrapper.find('button[aria-label="Move Dark up"]').trigger('click')
		expect(wrapper.find('.preview-value').text()).toBe('dark → modern → default')

		// Apply Stack
		const applyBtn = wrapper.findAll('.k-modal-footer button').find((b) => b.text() === 'Apply Stack')
		expect(applyBtn).toBeDefined()
		await applyBtn!.trigger('click')

		expect(wrapper.emitted('apply')).toEqual([[['dark', 'modern']]])
		expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
	})

	it('resets draft stack to default fallback', async () => {
		const wrapper = mount(PresetStackModal, {
			props: {
				modelValue: true,
				availablePresets,
				activeStack: ['glassmorphic', 'dark']
			},
			global: {
				stubs: {
					KModal: KModalStub,
					KButton: KButtonStub
				}
			}
		})

		expect(wrapper.find('.preview-value').text()).toBe('glassmorphic → dark → default')

		const resetBtn = wrapper.findAll('.k-modal-footer button').find((b) => b.text() === 'Reset')
		expect(resetBtn).toBeDefined()
		await resetBtn!.trigger('click')

		expect(wrapper.find('.preview-value').text()).toBe('default')
	})
})

describe('AppHeader preset stack selector', () => {
	let mockAppConfig: {
		katluxToolkit: {
			presetList: Array<{ name: string; value: string | string[] }>
			activePreset: string | string[]
		}
	}
	let mockCookie: ReturnType<typeof ref<string | null>>
	let mockState: ReturnType<typeof ref<string | string[]>>
	let setActivePresetSpy: ReturnType<typeof vi.fn>

	beforeEach(() => {
		mockAppConfig = {
			katluxToolkit: {
				presetList: [
					{ name: 'Default', value: 'default' },
					{ name: 'Modern', value: 'modern' },
					{ name: 'Dark', value: 'dark' },
					{ name: 'Glassmorphic', value: 'glassmorphic' }
				],
				activePreset: 'default'
			}
		}
		mockCookie = ref<string | null>(null)
		mockState = ref<string | string[]>('default')
		setActivePresetSpy = vi.fn()

		;(globalThis as any).useAppConfig = () => mockAppConfig
		;(globalThis as any).useCookie = () => mockCookie
		;(globalThis as any).useState = () => mockState
		;(globalThis as any).useRoute = () => ({ path: '/', query: {}, params: {} })
		;(globalThis as any).useNuxtApp = () => ({ $t: (k: string) => k })
	})

	it('opens the modal from the header button and persists an arbitrary preset stack', async () => {
		const wrapper = mount(AppHeader, {
			global: {
				stubs: {
					KModal: KModalStub,
					KButton: KButtonStub,
					PresetStackModal,
					KatluxLogo: { template: '<div class="logo-stub" />' },
					NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
				}
			}
		})

		const triggerBtn = wrapper.find('.preset-trigger-btn')
		expect(triggerBtn.exists()).toBe(true)
		expect(triggerBtn.attributes('aria-label')).toBe('Configure theme preset stack')
		expect(wrapper.find('.k-modal-stub').exists()).toBe(false)

		await triggerBtn.trigger('click')
		expect(wrapper.find('.k-modal-stub').exists()).toBe(true)

		// Build a custom stack not present in presetList: ['glassmorphic', 'dark']
		await wrapper.find('button[aria-label="Add Glassmorphic preset"]').trigger('click')
		await wrapper.find('button[aria-label="Add Dark preset"]').trigger('click')

		const applyBtn = wrapper.findAll('.k-modal-footer button').find((b) => b.text() === 'Apply Stack')
		await applyBtn!.trigger('click')

		expect(mockState.value).toEqual(['glassmorphic', 'dark'])
		expect(mockAppConfig.katluxToolkit.activePreset).toEqual(['glassmorphic', 'dark'])
		expect(mockCookie.value).toBe(JSON.stringify(['glassmorphic', 'dark']))
		expect(wrapper.find('.preset-trigger-label').text()).toBe('Glassmorphic + Dark')
		expect(wrapper.find('.preset-trigger-count').text()).toBe('(2)')
		expect(wrapper.find('.k-modal-stub').exists()).toBe(false)
	})
})
