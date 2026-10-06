import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import { useKatluxForm, type StandardSchemaV1 } from '../../packages/katlux-toolkit/src/runtime/composables/useKatluxForm'
import { clearPresetComponentCache } from '../../packages/katlux-toolkit/src/runtime/composables/usePresetComponent'

// Real KButton component to test DOM-level double submit prevention
import KButton from '../../packages/katlux-toolkit/src/runtime/components/KButton/KButton.global.vue'

describe('TASK-026-4: useKatluxForm Concurrency & Race Condition Tests', () => {
	let consoleWarnSpy: ReturnType<typeof vi.spyOn>
	let consoleErrorSpy: ReturnType<typeof vi.spyOn>

	beforeEach(() => {
		clearPresetComponentCache()
		document.body.innerHTML = ''
		consoleWarnSpy = vi.spyOn(console, 'warn')
		consoleErrorSpy = vi.spyOn(console, 'error')
	})

	afterEach(() => {
		clearPresetComponentCache()
		document.body.innerHTML = ''
		expect(consoleErrorSpy).not.toHaveBeenCalled()
		expect(consoleWarnSpy).not.toHaveBeenCalled()
		vi.restoreAllMocks()
	})

	describe('1. Double click / Synchronous concurrent submit() invocations', () => {
		it('calling submit() twice synchronously with slow onValid (200ms) invokes onValid exactly once and submitCount is 1', async () => {
			const form = useKatluxForm({
				initialValues: { name: 'Katlux' }
			})

			const onValid = vi.fn(async () => {
				await new Promise((r) => setTimeout(r, 200))
			})

			const submit = form.handleSubmit(onValid)

			// Synchronously trigger two submit calls without awaiting
			const p1 = submit()
			const p2 = submit()

			expect(form.isSubmitting.value).toBe(true)
			expect(form.submitCount.value).toBe(1)

			await Promise.all([p1, p2])

			expect(onValid).toHaveBeenCalledTimes(1)
			expect(form.submitCount.value).toBe(1)
			expect(form.isSubmitting.value).toBe(false)
		})
	})

	describe('2. Double click via DOM on real KButton type="submit"', () => {
		it('two rapid click events on a real KButton inside form invokes onValid once, button is disabled during submit', async () => {
			let formInstance!: ReturnType<typeof useKatluxForm>
			const onValid = vi.fn(async () => {
				await new Promise((r) => setTimeout(r, 150))
			})

			const TestComponent = defineComponent({
				components: { KButton },
				setup() {
					formInstance = useKatluxForm({
						initialValues: { title: 'Test Task' }
					})
					const submit = formInstance.handleSubmit(onValid)
					return { form: formInstance, submit }
				},
				template: `
					<form @submit.prevent="submit">
						<KButton type="primary" :loading="form.isSubmitting.value" @click="submit" id="submit-btn">
							Submit Form
						</KButton>
					</form>
				`
			})

			const wrapper = mount(TestComponent, {
				global: {
					components: { KButton },
					stubs: { NuxtLink: { template: '<a><slot /></a>' } }
				}
			})

			const buttonEl = wrapper.find('#submit-btn')
			expect(buttonEl.exists()).toBe(true)

			// Dispatch two rapid click events
			buttonEl.trigger('click')
			buttonEl.trigger('click')
			await nextTick()

			expect(formInstance.isSubmitting.value).toBe(true)
			expect(formInstance.submitCount.value).toBe(1)

			// Native button has disabled attribute while loading
			const nativeButton = wrapper.find('button.KButton')
			expect(nativeButton.attributes('disabled')).toBeDefined()

			// Wait for slow onValid to resolve
			await new Promise((r) => setTimeout(r, 170))
			await nextTick()

			expect(onValid).toHaveBeenCalledTimes(1)
			expect(formInstance.isSubmitting.value).toBe(false)
			expect(nativeButton.attributes('disabled')).toBeUndefined()
		})
	})

	describe('3. Two separate handleSubmit() closures on the same form', () => {
		it('two separate handleSubmit() closures share the submitting guard: submitting closure A blocks closure B', async () => {
			const form = useKatluxForm({
				initialValues: { data: 'payload' }
			})

			const onValidA = vi.fn(async () => {
				await new Promise((r) => setTimeout(r, 100))
			})
			const onValidB = vi.fn(async () => {})

			const submitA = form.handleSubmit(onValidA)
			const submitB = form.handleSubmit(onValidB)

			// Start submitA
			const pA = submitA()
			expect(form.isSubmitting.value).toBe(true)

			// Attempt submitB concurrently
			const pB = submitB()

			await Promise.all([pA, pB])

			expect(onValidA).toHaveBeenCalledTimes(1)
			expect(onValidB).not.toHaveBeenCalled()
			expect(form.submitCount.value).toBe(1)
			expect(form.isSubmitting.value).toBe(false)
		})
	})

	describe('4. Reset during in-flight submit', () => {
		it('reset() called while onValid is awaiting does not allow late completion to corrupt reset state or overwrite subsequent submit', async () => {
			const form = useKatluxForm({
				initialValues: { title: 'Initial', status: 'draft' }
			})

			form.setValue('title', 'Dirty Title')
			form.setValue('status', 'in-progress')

			let submit1Finished = false
			const onValid1 = vi.fn(async () => {
				await new Promise((r) => setTimeout(r, 150))
				submit1Finished = true
			})

			const submit1 = form.handleSubmit(onValid1)

			// Start submit 1
			const p1 = submit1()
			expect(form.isSubmitting.value).toBe(true)
			expect(form.submitCount.value).toBe(1)

			// Mid-flight reset at 30ms
			await new Promise((r) => setTimeout(r, 30))
			form.reset()

			expect(form.values.title).toBe('Initial')
			expect(form.values.status).toBe('draft')
			expect(form.isDirty.value).toBe(false)
			expect(form.submitCount.value).toBe(0)
			expect(form.isSubmitting.value).toBe(false)

			// Start submit 2 with second set of values
			form.setValue('title', 'Second Title')
			const onValid2 = vi.fn(async () => {
				await new Promise((r) => setTimeout(r, 200))
			})
			const submit2 = form.handleSubmit(onValid2)
			const p2 = submit2()

			expect(form.isSubmitting.value).toBe(true)
			expect(form.submitCount.value).toBe(1)

			// Wait for submit 1 to complete (at ~150ms)
			await p1
			expect(submit1Finished).toBe(true)

			// CRITICAL: Submit 1's finally must NOT have set isSubmitting to false,
			// because Submit 2 is currently running!
			expect(form.isSubmitting.value).toBe(true)
			expect(form.values.title).toBe('Second Title')

			// Wait for submit 2 to finish
			await p2
			expect(onValid2).toHaveBeenCalledTimes(1)
			expect(form.isSubmitting.value).toBe(false)
			expect(form.values.title).toBe('Second Title')
		})
	})

	describe('5. Values edited during async validation', () => {
		it('editing values mid-validation does not allow stale validation results to overwrite fresh errors', async () => {
			const asyncSchema: StandardSchemaV1<{ email: string }> = {
				'~standard': {
					version: 1,
					vendor: 'async-email-checker',
					validate: async (val: any) => {
						await new Promise((r) => setTimeout(r, 80))
						if (val.email === 'stale@bad.com') {
							return {
								issues: [{ message: 'Email stale@bad.com is banned', path: ['email'] }]
							}
						}
						return { value: val }
					}
				}
			}

			const form = useKatluxForm({
				schema: asyncSchema,
				initialValues: { email: 'stale@bad.com' }
			})

			const onValid = vi.fn()
			const onInvalid = vi.fn()
			const submit = form.handleSubmit(onValid, onInvalid)

			// Start submit with 'stale@bad.com'
			const p = submit()

			// While async validation is running (at 20ms), user edits email to 'fresh@good.com'
			await new Promise((r) => setTimeout(r, 20))
			form.setValue('email', 'fresh@good.com')

			await p

			// Stale error for old value must NOT overwrite or corrupt errors for new value
			expect(form.errors.value.email).toBeUndefined()
		})
	})

	describe('6. onValid throws', () => {
		it('isSubmitting resets to false, error propagates to caller, and subsequent submit succeeds', async () => {
			const form = useKatluxForm({
				initialValues: { count: 1 }
			})

			const failingOnValid = vi.fn(async () => {
				throw new Error('Network server failure')
			})
			const submitFail = form.handleSubmit(failingOnValid)

			// Error must propagate to caller
			await expect(submitFail()).rejects.toThrow('Network server failure')

			// isSubmitting must have been reset to false in finally
			expect(form.isSubmitting.value).toBe(false)

			// Subsequent submit must proceed normally
			const successOnValid = vi.fn(async () => 'OK')
			const submitSuccess = form.handleSubmit(successOnValid)

			await submitSuccess()
			expect(successOnValid).toHaveBeenCalledTimes(1)
			expect(form.isSubmitting.value).toBe(false)
			expect(form.submitCount.value).toBe(2)
		})
	})

	describe('7. Unmount during submit', () => {
		it('unmounting while onValid is pending produces no unmounted state warnings or unhandled rejections', async () => {
			let formInstance!: ReturnType<typeof useKatluxForm>
			let resolveSubmission!: () => void

			const onValid = vi.fn(() => new Promise<void>((resolve) => {
				resolveSubmission = resolve
			}))

			const TestComponent = defineComponent({
				components: { KButton },
				setup() {
					formInstance = useKatluxForm({
						initialValues: { notes: 'Pending unmount' }
					})
					const submit = formInstance.handleSubmit(onValid)
					return { form: formInstance, submit }
				},
				template: `
					<form @submit.prevent="submit">
						<KButton id="submit-btn" :loading="form.isSubmitting.value" @click="submit">Submit</KButton>
					</form>
				`
			})

			const wrapper = mount(TestComponent, {
				global: {
					components: { KButton },
					stubs: { NuxtLink: { template: '<a><slot /></a>' } }
				}
			})

			await wrapper.find('#submit-btn').trigger('click')
			await nextTick()

			expect(formInstance.isSubmitting.value).toBe(true)

			// Unmount while onValid is awaiting
			wrapper.unmount()
			await nextTick()

			// Complete onValid after component is unmounted
			resolveSubmission()
			await nextTick()
			await new Promise((r) => setTimeout(r, 20))

			expect(onValid).toHaveBeenCalledTimes(1)
		})
	})

	describe('8. validate() race', () => {
		it('out-of-order async field validations ensure the latest call always wins (stale result discarded)', async () => {
			let resolveSlow!: (res: any) => void
			let resolveFast!: (res: any) => void

			let callCount = 0

			const asyncSchema: StandardSchemaV1<{ query: string }> = {
				'~standard': {
					version: 1,
					vendor: 'race-validator',
					validate: () => {
						callCount++
						if (callCount === 1) {
							// Call 1: slow
							return new Promise((resolve) => {
								resolveSlow = () => resolve({
									issues: [{ message: 'Stale slow error (call 1)', path: ['query'] }]
								})
							})
						} else {
							// Call 2: fast
							return new Promise((resolve) => {
								resolveFast = () => resolve({
									issues: [{ message: 'Latest fresh error (call 2)', path: ['query'] }]
								})
							})
						}
					}
				}
			}

			const form = useKatluxForm({
				schema: asyncSchema,
				initialValues: { query: 'test' }
			})

			// Trigger call 1
			const p1 = form.validate('query')

			// Trigger call 2 immediately after
			const p2 = form.validate('query')

			// Resolve Call 2 FIRST (fast)
			resolveFast(null)
			await p2

			expect(form.errors.value.query).toBe('Latest fresh error (call 2)')

			// Resolve Call 1 LATER (slow out-of-order)
			resolveSlow(null)
			await p1

			// Call 1 MUST BE DISCARDED; query error must remain call 2's fresh error
			expect(form.errors.value.query).toBe('Latest fresh error (call 2)')
		})
	})
})
