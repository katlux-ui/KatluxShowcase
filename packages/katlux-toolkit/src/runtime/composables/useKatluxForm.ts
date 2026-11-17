import { ref, reactive, computed, nextTick, type Ref, type ComputedRef } from 'vue'
import { focusTarget } from '../utils/dom'

/**
 * Standard Schema V1 Specification interface (Lightweight definition)
 * Compatible with @standard-schema/spec without forcing a runtime dependency.
 */
export interface StandardSchemaV1<Input = unknown, Output = Input> {
	readonly '~standard': {
		readonly version: 1
		readonly vendor: string
		readonly validate: (value: unknown) => StandardSchemaV1.Result<Output> | Promise<StandardSchemaV1.Result<Output>>
		readonly types?: {
			readonly input: Input
			readonly output: Output
		}
	}
}

export namespace StandardSchemaV1 {
	export type Result<Output> = SuccessResult<Output> | FailureResult
	export interface SuccessResult<Output> {
		readonly value: Output
		readonly issues?: undefined
	}
	export interface FailureResult {
		readonly issues: ReadonlyArray<Issue>
	}
	export interface Issue {
		readonly message: string
		readonly path?: ReadonlyArray<PropertyKey | PathSegment>
	}
	export interface PathSegment {
		readonly key: PropertyKey
	}
}

/**
 * Zod-compatible schema interface
 */
export interface ZodLikeSchema<TOutput = unknown> {
	safeParse?: (data: unknown) => { success: true; data: TOutput } | { success: false; error: { issues: Array<{ path: Array<string | number>; message: string }> } }
	safeParseAsync?: (data: unknown) => Promise<{ success: true; data: TOutput } | { success: false; error: { issues: Array<{ path: Array<string | number>; message: string }> } }>
}

/**
 * Custom validation function
 */
export type CustomValidator<T = unknown> = (values: T) => Record<string, string> | Promise<Record<string, string>>

export type KatluxFormSchema<T = any> = StandardSchemaV1<unknown, T> | ZodLikeSchema<T> | CustomValidator<T>

export type ValidationMode = 'onBlur' | 'onChange' | 'onSubmit'

export interface UseKatluxFormOptions<TValues extends Record<string, unknown> = Record<string, unknown>, TOutput = TValues> {
	/**
	 * Initial form values
	 */
	initialValues?: TValues
	/**
	 * Schema or validator function (Standard Schema, Zod, or custom callback)
	 */
	schema?: KatluxFormSchema<TOutput> | KatluxFormSchema<TValues> | KatluxFormSchema<any>
	/**
	 * When to trigger validation for fields
	 * @default 'onBlur'
	 */
	mode?: ValidationMode
	/**
	 * When to re-validate fields that currently have an active error
	 * @default 'onChange'
	 */
	reValidateMode?: ValidationMode
	/**
	 * Automatically focus the first invalid field upon failed submission
	 * @default true
	 */
	focusOnError?: boolean
}

export interface RegisterOptions {
	/**
	 * Transform value before saving to form state
	 */
	transform?: (value: unknown) => unknown
	/**
	 * Custom validation state override (e.g. 'warning')
	 */
	validation?: 'error' | 'warning' | 'success' | null
	/**
	 * Custom validation text override
	 */
	validationText?: string
}

export interface FieldBinding<T = unknown> {
	name: string
	modelValue: T
	'onUpdate:modelValue': (value: T) => void
	validation: 'error' | 'warning' | 'success' | null
	validationText: string
	onBlur: () => void
	'aria-invalid'?: boolean
	'aria-describedby'?: string
}

/**
 * Deep getter using dot notation (e.g. 'address.city')
 */
function getByPath(obj: unknown, path: string): unknown {
	if (!obj || !path || typeof obj !== 'object') return undefined
	const parts = path.replace(/\[(\w+)\]/g, '.$1').split('.')
	let current: unknown = obj
	for (const part of parts) {
		if (current == null || typeof current !== 'object') return undefined
		current = (current as Record<string, unknown>)[part]
	}
	return current
}

/**
 * Deep setter using dot notation (e.g. 'address.city')
 */
function setByPath(obj: unknown, path: string, value: unknown): void {
	if (!obj || !path || typeof obj !== 'object') return
	const parts = path.replace(/\[(\w+)\]/g, '.$1').split('.')
	let current: Record<string, unknown> = obj as Record<string, unknown>
	for (let i = 0; i < parts.length - 1; i++) {
		const part = parts[i]
		if (!(part in current) || current[part] == null || typeof current[part] !== 'object') {
			const nextPart = parts[i + 1]
			current[part] = /^\d+$/.test(nextPart) ? [] : {}
		}
		current = current[part] as Record<string, unknown>
	}
	current[parts[parts.length - 1]] = value
}

/**
 * Deep clone utility for form reset state
 */
function deepClone<T>(val: T): T {
	if (val === null || typeof val !== 'object') return val
	if (val instanceof Date) return new Date(val.getTime()) as unknown as T
	if (Array.isArray(val)) return val.map(deepClone) as unknown as T
	const copy: Record<string, unknown> = {}
	for (const key of Object.keys(val as Record<string, unknown>)) {
		copy[key] = deepClone((val as Record<string, unknown>)[key])
	}
	return copy as T
}

/**
 * Schema-based Form Validation Composable
 *
 * Provides reactive form state, zero-boilerplate component binding (`v-bind="register('fieldName')"`),
 * standard schema / Zod validation interoperability, granular triggers, and error focus handling.
 */
export function useKatluxForm<TValues extends Record<string, unknown> = Record<string, unknown>, TOutput = TValues>(
	options: UseKatluxFormOptions<TValues, TOutput> = {}
) {
	const initialValues = deepClone(options.initialValues || ({} as TValues))
	const values = reactive<TValues>(deepClone(initialValues))

	const mode = options.mode || 'onBlur'
	const reValidateMode = options.reValidateMode || 'onChange'
	const focusOnError = options.focusOnError !== false

	const errors = ref<Record<string, string>>({})
	const touched = ref<Record<string, boolean>>({})
	const dirtyFields = ref<Record<string, boolean>>({})
	const isSubmitting = ref(false)
	const submitCount = ref(0)

	const isDirty = computed(() => Object.values(dirtyFields.value).some(Boolean))
	const isValid = computed(() => Object.keys(errors.value).length === 0)

	function registerErrorPaths(errorMap: Record<string, string>, pathStr: string, message: string) {
		if (!pathStr) {
			errorMap[''] = message
			return
		}
		errorMap[pathStr] = message
		// If path contains dot notation with digits like items.0.name, also index items[0].name
		const bracketPath = pathStr.replace(/\.(\d+)(?=\.|$)/g, '[$1]')
		if (bracketPath !== pathStr && !errorMap[bracketPath]) {
			errorMap[bracketPath] = message
		}
		// If path contains bracket notation like items[0].name, also index items.0.name
		const dotPath = pathStr.replace(/\[(\d+)\]/g, '.$1')
		if (dotPath !== pathStr && !errorMap[dotPath]) {
			errorMap[dotPath] = message
		}
	}

	function parseValidationResult(
		rawResult: unknown,
		schemaType: 'standard' | 'zod' | 'custom',
		dataToValidate: unknown
	): { valid: boolean; output: TOutput; errors: Record<string, string> } {
		if (schemaType === 'standard') {
			const res = rawResult as StandardSchemaV1.Result<TOutput>
			if (res.issues && res.issues.length > 0) {
				const errorMap: Record<string, string> = {}
				for (const issue of res.issues) {
					const pathStr = issue.path && issue.path.length > 0
						? issue.path.map((seg: unknown) => typeof seg === 'object' && seg !== null && 'key' in seg ? String((seg as { key: PropertyKey }).key) : String(seg)).join('.')
						: ''
					registerErrorPaths(errorMap, pathStr, issue.message)
				}
				return { valid: false, output: dataToValidate as TOutput, errors: errorMap }
			}
			return { valid: true, output: (res as StandardSchemaV1.SuccessResult<TOutput>).value ?? (dataToValidate as TOutput), errors: {} }
		}

		if (schemaType === 'zod') {
			const res = rawResult as { success: true; data: TOutput } | { success: false; error: { issues: Array<{ path: Array<string | number>; message: string }> } }
			if (res.success === false) {
				const errorMap: Record<string, string> = {}
				if ('error' in res && res.error && Array.isArray(res.error.issues)) {
					for (const issue of res.error.issues) {
						const pathStr = issue.path ? issue.path.join('.') : ''
						registerErrorPaths(errorMap, pathStr, issue.message)
					}
				}
				return { valid: false, output: dataToValidate as TOutput, errors: errorMap }
			}
			return { valid: true, output: res.data ?? (dataToValidate as TOutput), errors: {} }
		}

		if (schemaType === 'custom') {
			const errorMap: Record<string, string> = {}
			const rawErrors = (rawResult || {}) as Record<string, string>
			for (const [key, msg] of Object.entries(rawErrors)) {
				registerErrorPaths(errorMap, key, String(msg))
			}
			const valid = Object.keys(errorMap).length === 0
			return { valid, output: dataToValidate as TOutput, errors: errorMap }
		}

		return { valid: true, output: dataToValidate as TOutput, errors: {} }
	}

	/**
	 * Run validation against provided schema or custom validator (sync or async)
	 */
	function runValidation(
		dataToValidate: unknown
	): { valid: boolean; output: TOutput; errors: Record<string, string> } | Promise<{ valid: boolean; output: TOutput; errors: Record<string, string> }> {
		const schema = options.schema
		if (!schema) {
			return { valid: true, output: dataToValidate as TOutput, errors: {} }
		}

		// 1. Standard Schema specification v1
		if (typeof schema === 'object' && schema !== null && '~standard' in schema) {
			const standardSchema = schema as unknown as StandardSchemaV1<unknown, TOutput>
			if (typeof standardSchema['~standard']?.validate === 'function') {
				const res = standardSchema['~standard'].validate(dataToValidate)
				if (res && typeof (res as Promise<unknown>).then === 'function') {
					return (res as Promise<StandardSchemaV1.Result<TOutput>>).then((r) => parseValidationResult(r, 'standard', dataToValidate))
				}
				return parseValidationResult(res, 'standard', dataToValidate)
			}
		}

		// 2. Zod-like schema (safeParse or safeParseAsync)
		if (typeof schema === 'object' && schema !== null) {
			const zodSchema = schema as ZodLikeSchema<TOutput>
			if (typeof zodSchema.safeParse === 'function') {
				const res = zodSchema.safeParse(dataToValidate)
				return parseValidationResult(res, 'zod', dataToValidate)
			}
			if (typeof zodSchema.safeParseAsync === 'function') {
				return zodSchema.safeParseAsync(dataToValidate).then((res) => parseValidationResult(res, 'zod', dataToValidate))
			}
		}

		// 3. Custom validator function
		if (typeof schema === 'function') {
			const res = (schema as CustomValidator<TValues>)(dataToValidate as TValues)
			if (res && typeof (res as Promise<Record<string, string>>).then === 'function') {
				return (res as Promise<Record<string, string>>).then((r) => parseValidationResult(r, 'custom', dataToValidate))
			}
			return parseValidationResult(res, 'custom', dataToValidate)
		}

		return { valid: true, output: dataToValidate as TOutput, errors: {} }
	}

	function applyErrors(targetPath: string | undefined, newErrors: Record<string, string>): boolean {
		if (targetPath) {
			const bracketPath = targetPath.replace(/\.(\d+)(?=\.|$)/g, '[$1]')
			const dotPath = targetPath.replace(/\[(\d+)\]/g, '.$1')
			const err = newErrors[targetPath] || newErrors[bracketPath] || newErrors[dotPath]
			if (err) {
				errors.value = { ...errors.value, [targetPath]: err }
				return false
			} else {
				const nextErrors = { ...errors.value }
				delete nextErrors[targetPath]
				delete nextErrors[bracketPath]
				delete nextErrors[dotPath]
				errors.value = nextErrors
				return true
			}
		} else {
			errors.value = newErrors
			return Object.keys(newErrors).length === 0
		}
	}

	let validationSeq = 0
	let submitSeq = 0

	/**
	 * Validate entire form or a specific field path (supports sync and async)
	 */
	function validate(targetPath?: string): boolean | Promise<boolean> {
		const seq = ++validationSeq
		const result = runValidation(values)
		if (result && typeof (result as Promise<unknown>).then === 'function') {
			return (result as Promise<{ valid: boolean; output: TOutput; errors: Record<string, string> }>).then(({ errors: newErrors }) => {
				if (seq !== validationSeq) {
					// Discard stale async validation result
					return Object.keys(errors.value).length === 0
				}
				return applyErrors(targetPath, newErrors)
			})
		}
		return applyErrors(targetPath, (result as { errors: Record<string, string> }).errors)
	}

	/**
	 * Programmatically set field value
	 */
	function setValue(path: string, val: unknown, opts: { shouldDirty?: boolean; shouldValidate?: boolean } = {}) {
		setByPath(values, path, val)
		if (opts.shouldDirty !== false) {
			dirtyFields.value = { ...dirtyFields.value, [path]: true }
		}
		if (opts.shouldValidate) {
			validate(path)
		}
	}

	/**
	 * Programmatically get field value
	 */
	function getValue(path: string): unknown {
		return getByPath(values, path)
	}

	/**
	 * Programmatically set error message for field
	 */
	function setError(path: string, message: string) {
		errors.value = { ...errors.value, [path]: message }
	}

	/**
	 * Programmatically clear error(s)
	 */
	function clearErrors(path?: string) {
		if (path) {
			const nextErrors = { ...errors.value }
			delete nextErrors[path]
			errors.value = nextErrors
		} else {
			errors.value = {}
		}
	}

	/**
	 * Programmatically set touched state
	 */
	function setTouched(path: string, isTouchedVal = true) {
		touched.value = { ...touched.value, [path]: isTouchedVal }
	}

	/**
	 * Reset form to initial state
	 */
	function reset(newValues?: Partial<TValues>) {
		const targetValues = newValues ? deepClone(newValues) : deepClone(initialValues)
		for (const key of Object.keys(values)) {
			delete (values as Record<string, unknown>)[key]
		}
		Object.assign(values, targetValues)

		errors.value = {}
		touched.value = {}
		dirtyFields.value = {}
		submitCount.value = 0
		isSubmitting.value = false
		submitSeq++
		validationSeq++
	}

	/**
	 * Register input field with Katlux binding contract
	 */
	function register<T = unknown>(path: string, regOptions: RegisterOptions = {}): FieldBinding<T> {
		return {
			name: path,
			get modelValue() {
				return getByPath(values, path) as T
			},
			'onUpdate:modelValue': (newVal: unknown) => {
				let transformed = newVal
				if (regOptions.transform) {
					if (regOptions.transform === Number) {
						transformed = (newVal === '' || newVal === null || newVal === undefined) ? '' : Number(newVal)
					} else {
						transformed = regOptions.transform(newVal)
					}
				}
				setByPath(values, path, transformed)
				const initialVal = getByPath(initialValues, path)
				const isFieldDirty = JSON.stringify(transformed) !== JSON.stringify(initialVal)
				dirtyFields.value = { ...dirtyFields.value, [path]: isFieldDirty }

				const hasActiveError = !!errors.value[path]
				if (mode === 'onChange' || (hasActiveError && reValidateMode === 'onChange')) {
					validate(path)
				}
			},
			get validation() {
				if (regOptions.validation !== undefined) {
					return regOptions.validation
				}
				return errors.value[path] ? 'error' : null
			},
			get validationText() {
				if (regOptions.validationText !== undefined) {
					return regOptions.validationText
				}
				return errors.value[path] || ''
			},
			get 'aria-invalid'() {
				return !!errors.value[path]
			},
			get 'aria-describedby'() {
				return errors.value[path] ? `${path}-error` : undefined
			},
			onBlur: () => {
				touched.value = { ...touched.value, [path]: true }
				const hasActiveError = !!errors.value[path]
				if (mode === 'onBlur' || (hasActiveError && reValidateMode === 'onBlur')) {
					validate(path)
				}
			}
		}
	}

	/**
	 * Focus the first invalid element in the document
	 */
	function focusFirstInvalid(fieldPath: string) {
		if (typeof document === 'undefined') return
		nextTick(() => {
			const escapeSelector = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
				? CSS.escape
				: (v: string) => v.replace(/["\\]/g, '\\$&')
			const escaped = escapeSelector(fieldPath)
			const selector = `[name="${escaped}"], #${escaped}, [data-field="${escaped}"]`
			const el = document.querySelector(selector)
			if (el) {
				focusTarget(el)
			}
		})
	}

	/**
	 * Form submit handler with validation and automatic focus
	 */
	function handleSubmit(
		onValid: (values: TOutput, event?: Event) => unknown | Promise<unknown>,
		onInvalid?: (errors: Record<string, string>, values: TValues) => unknown | Promise<unknown>
	) {
		return async (event?: Event) => {
			if (isSubmitting.value) return
			if (event && typeof event.preventDefault === 'function') {
				event.preventDefault()
			}

			const currentSubmitId = ++submitSeq
			submitCount.value += 1
			isSubmitting.value = true

			try {
				const snapshotValues = deepClone(values)
				const res = await runValidation(snapshotValues)
				if (currentSubmitId !== submitSeq) {
					return
				}

				const { valid, output, errors: newErrors } = res

				if (!valid) {
					const errorsToApply: Record<string, string> = {}
					for (const [errPath, errMsg] of Object.entries(newErrors)) {
						const currentVal = getByPath(values, errPath)
						const snapVal = getByPath(snapshotValues, errPath)
						if (JSON.stringify(currentVal) === JSON.stringify(snapVal)) {
							errorsToApply[errPath] = errMsg
						}
					}
					errors.value = errorsToApply

					const firstErrorKey = Object.keys(newErrors)[0]
					if (focusOnError && firstErrorKey) {
						focusFirstInvalid(firstErrorKey)
					}
					if (onInvalid) {
						await onInvalid(newErrors, snapshotValues as unknown as TValues)
					}
					return
				}

				errors.value = {}
				await onValid(output, event)
			} finally {
				if (currentSubmitId === submitSeq) {
					isSubmitting.value = false
				}
			}
		}
	}

	return {
		values,
		errors,
		touched,
		dirtyFields,
		isDirty,
		isValid,
		isSubmitting,
		submitCount,
		register,
		validate,
		setValue,
		getValue,
		setError,
		clearErrors,
		setTouched,
		reset,
		handleSubmit
	}
}
