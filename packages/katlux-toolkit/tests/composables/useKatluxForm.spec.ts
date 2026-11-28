import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useKatluxForm, type StandardSchemaV1, type ZodLikeSchema } from '#toolkit/composables/useKatluxForm'

describe('useKatluxForm Composable Unit Tests', () => {
	beforeEach(() => {
		document.body.innerHTML = ''
	})

	describe('Basic State & Registration', () => {
		it('initializes with default values and reactive state flags', () => {
			const form = useKatluxForm({
				initialValues: {
					username: 'cagatay',
					age: 28
				}
			})

			expect(form.values.username).toBe('cagatay')
			expect(form.values.age).toBe(28)
			expect(form.isDirty.value).toBe(false)
			expect(form.isValid.value).toBe(true)
			expect(form.isSubmitting.value).toBe(false)
			expect(form.submitCount.value).toBe(0)
		})

		it('provides register contract matching Katlux component props', () => {
			const form = useKatluxForm({
				initialValues: { email: '' }
			})

			const emailBinding = form.register('email')
			expect(emailBinding.name).toBe('email')
			expect(emailBinding.modelValue).toBe('')
			expect(emailBinding.validation).toBeNull()
			expect(emailBinding.validationText).toBe('')

			// Update value via emitted onUpdate:modelValue
			emailBinding['onUpdate:modelValue']('test@example.com')
			expect(form.values.email).toBe('test@example.com')
			expect(form.dirtyFields.value.email).toBe(true)
			expect(form.isDirty.value).toBe(true)
		})

		it('supports nested dot notation paths for deep form objects', () => {
			const form = useKatluxForm({
				initialValues: {
					profile: {
						address: {
							city: 'Istanbul',
							zip: '34000'
						}
					}
				}
			})

			const cityBinding = form.register('profile.address.city')
			expect(cityBinding.modelValue).toBe('Istanbul')

			cityBinding['onUpdate:modelValue']('Ankara')
			expect(form.values.profile.address.city).toBe('Ankara')
			expect(form.getValue('profile.address.city')).toBe('Ankara')

			form.setValue('profile.address.zip', '06000')
			expect(form.values.profile.address.zip).toBe('06000')
		})

		it('supports transform option in register', () => {
			const form = useKatluxForm({
				initialValues: { code: '' }
			})

			const codeBinding = form.register('code', {
				transform: (val) => String(val).toUpperCase()
			})

			codeBinding['onUpdate:modelValue']('abc')
			expect(form.values.code).toBe('ABC')
		})
	})

	describe('Standard Schema Specification Interoperability', () => {
		it('validates synchronously with Standard Schema V1', async () => {
			const standardSchema: StandardSchemaV1<{ name: string }> = {
				'~standard': {
					version: 1,
					vendor: 'test-standard',
					validate: (val: any) => {
						if (!val.name || val.name.length < 3) {
							return {
								issues: [
									{
										message: 'Name must be at least 3 characters',
										path: [{ key: 'name' }]
									}
								]
							}
						}
						return { value: val }
					}
				}
			}

			const form = useKatluxForm({
				schema: standardSchema,
				initialValues: { name: 'Jo' }
			})

			const isValid = await form.validate()
			expect(isValid).toBe(false)
			expect(form.errors.value.name).toBe('Name must be at least 3 characters')

			const nameBinding = form.register('name')
			expect(nameBinding.validation).toBe('error')
			expect(nameBinding.validationText).toBe('Name must be at least 3 characters')

			// Fix the input
			nameBinding['onUpdate:modelValue']('John')
			expect(form.errors.value.name).toBeUndefined()
			expect(nameBinding.validation).toBeNull()
		})

		it('validates asynchronously with Standard Schema V1', async () => {
			const asyncStandardSchema: StandardSchemaV1<{ username: string }> = {
				'~standard': {
					version: 1,
					vendor: 'async-standard',
					validate: async (val: any) => {
						await new Promise((r) => setTimeout(r, 5))
						if (val.username === 'taken') {
							return {
								issues: [
									{
										message: 'Username is already taken',
										path: ['username']
									}
								]
							}
						}
						return { value: val }
					}
				}
			}

			const form = useKatluxForm({
				schema: asyncStandardSchema,
				initialValues: { username: 'taken' }
			})

			const isValid = await form.validate()
			expect(isValid).toBe(false)
			expect(form.errors.value.username).toBe('Username is already taken')
		})
	})

	describe('Zod-like Schema Interoperability', () => {
		it('validates with safeParse (Zod sync)', async () => {
			const zodSchema: ZodLikeSchema = {
				safeParse: (data: any) => {
					if (!data.email?.includes('@')) {
						return {
							success: false,
							error: {
								issues: [
									{
										path: ['email'],
										message: 'Invalid email address'
									}
								]
							}
						}
					}
					return { success: true, data }
				}
			}

			const form = useKatluxForm({
				schema: zodSchema,
				initialValues: { email: 'bad' }
			})

			const valid = await form.validate()
			expect(valid).toBe(false)
			expect(form.errors.value.email).toBe('Invalid email address')
		})

		it('validates with safeParseAsync (Zod async)', async () => {
			const zodAsyncSchema: ZodLikeSchema = {
				safeParseAsync: async (data: any) => {
					if (!data.password || data.password.length < 6) {
						return {
							success: false,
							error: {
								issues: [
									{
										path: ['password'],
										message: 'Password too short'
									}
								]
							}
						}
					}
					return { success: true, data }
				}
			}

			const form = useKatluxForm({
				schema: zodAsyncSchema,
				initialValues: { password: '123' }
			})

			const valid = await form.validate()
			expect(valid).toBe(false)
			expect(form.errors.value.password).toBe('Password too short')
		})
	})

	describe('Custom Validator Function', () => {
		it('supports simple callback validator', async () => {
			const form = useKatluxForm({
				initialValues: { age: 15 },
				schema: (values: any) => {
					const errors: Record<string, string> = {}
					if (values.age < 18) {
						errors.age = 'Must be 18 or older'
					}
					return errors
				}
			})

			const valid = await form.validate()
			expect(valid).toBe(false)
			expect(form.errors.value.age).toBe('Must be 18 or older')
		})
	})

	describe('Validation Modes & Trigger Timing', () => {
		const schema: ZodLikeSchema = {
			safeParse: (data: any) => {
				if (!data.title) {
					return {
						success: false,
						error: { issues: [{ path: ['title'], message: 'Title is required' }] }
					}
				}
				return { success: true, data }
			}
		}

		it('mode: onBlur does not validate on keystroke until blur event occurs', () => {
			const form = useKatluxForm({
				schema,
				initialValues: { title: '' },
				mode: 'onBlur'
			})

			const titleBinding = form.register('title')

			// Typing shouldn't trigger error yet
			titleBinding['onUpdate:modelValue']('')
			expect(form.errors.value.title).toBeUndefined()

			// Blur triggers validation
			titleBinding.onBlur()
			expect(form.errors.value.title).toBe('Title is required')
			expect(form.touched.value.title).toBe(true)

			// Once active error exists, reValidateMode: onChange clears it on fix
			titleBinding['onUpdate:modelValue']('Hello')
			expect(form.errors.value.title).toBeUndefined()
		})

		it('mode: onChange validates immediately on keystroke', () => {
			const form = useKatluxForm({
				schema,
				initialValues: { title: 'Initial' },
				mode: 'onChange'
			})

			const titleBinding = form.register('title')
			titleBinding['onUpdate:modelValue']('')
			expect(form.errors.value.title).toBe('Title is required')
		})

		it('mode: onSubmit delays validation until handleSubmit', async () => {
			const form = useKatluxForm({
				schema,
				initialValues: { title: '' },
				mode: 'onSubmit'
			})

			const titleBinding = form.register('title')
			titleBinding['onUpdate:modelValue']('')
			titleBinding.onBlur()
			expect(form.errors.value.title).toBeUndefined()

			const onValid = vi.fn()
			const onInvalid = vi.fn()
			const submit = form.handleSubmit(onValid, onInvalid)

			await submit()
			expect(onValid).not.toHaveBeenCalled()
			expect(onInvalid).toHaveBeenCalled()
			expect(form.errors.value.title).toBe('Title is required')
		})
	})

	describe('handleSubmit & Focus On Error', () => {
		it('calls onValid and passes validated output', async () => {
			const form = useKatluxForm({
				initialValues: { name: 'Katlux' }
			})

			const onValid = vi.fn()
			const onInvalid = vi.fn()
			const submit = form.handleSubmit(onValid, onInvalid)

			await submit()
			expect(onValid).toHaveBeenCalledWith({ name: 'Katlux' }, undefined)
			expect(onInvalid).not.toHaveBeenCalled()
			expect(form.submitCount.value).toBe(1)
		})

		it('focuses first invalid element in DOM on failed submit', async () => {
			const inputEl = document.createElement('input')
			inputEl.name = 'email'
			const focusSpy = vi.spyOn(inputEl, 'focus')
			document.body.appendChild(inputEl)

			const form = useKatluxForm({
				schema: {
					safeParse: () => ({
						success: false,
						error: { issues: [{ path: ['email'], message: 'Required' }] }
					})
				},
				initialValues: { email: '' },
				focusOnError: true
			})

			const submit = form.handleSubmit(vi.fn())
			await submit()

			await new Promise((resolve) => setTimeout(resolve, 10))
			expect(focusSpy).toHaveBeenCalled()
		})
	})

	describe('Form Reset & Programmatic Helpers', () => {
		it('resets form to initial values and clears errors/touched/dirty', () => {
			const form = useKatluxForm({
				initialValues: { count: 0, text: 'abc' }
			})

			form.setValue('count', 10)
			form.setError('text', 'Invalid text')
			form.setTouched('text', true)

			expect(form.values.count).toBe(10)
			expect(form.isDirty.value).toBe(true)
			expect(form.errors.value.text).toBe('Invalid text')

			form.reset()

			expect(form.values.count).toBe(0)
			expect(form.values.text).toBe('abc')
			expect(form.isDirty.value).toBe(false)
			expect(form.errors.value.text).toBeUndefined()
			expect(form.touched.value.text).toBeUndefined()
			expect(form.submitCount.value).toBe(0)
		})

		it('resets with new initial values when passed to reset()', () => {
			const form = useKatluxForm({
				initialValues: { name: 'A' }
			})

			form.reset({ name: 'B' })
			expect(form.values.name).toBe('B')
		})

		it('allows clearing specific or all errors', () => {
			const form = useKatluxForm()
			form.setError('fieldA', 'Error A')
			form.setError('fieldB', 'Error B')

			form.clearErrors('fieldA')
			expect(form.errors.value.fieldA).toBeUndefined()
			expect(form.errors.value.fieldB).toBe('Error B')

			form.clearErrors()
			expect(form.errors.value.fieldB).toBeUndefined()
		})

		it('preserves File, Map, Set, and RegExp instances in initialValues and reset', () => {
			const file = new File(['hello'], 'hello.txt', { type: 'text/plain' })
			const map = new Map([['a', 1]])
			const set = new Set(['x', 'y'])
			const regex = /abc/i

			const form = useKatluxForm({
				initialValues: { file, map, set, regex }
			})

			expect(form.values.file).toBeInstanceOf(File)
			expect(form.values.file.name).toBe('hello.txt')
			expect(form.values.map).toBeInstanceOf(Map)
			expect(form.values.map.get('a')).toBe(1)
			expect(form.values.set).toBeInstanceOf(Set)
			expect(form.values.set.has('x')).toBe(true)
			expect(form.values.regex).toBeInstanceOf(RegExp)
			expect(form.values.regex.source).toBe('abc')

			form.values.map.set('a', 99)
			form.reset()
			expect(form.values.file).toBeInstanceOf(File)
			expect(form.values.file.name).toBe('hello.txt')
			expect(form.values.map.get('a')).toBe(1)
		})
	})
})
