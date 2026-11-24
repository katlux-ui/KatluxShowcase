import { describe, it, expect } from 'vitest'
import { KLoaderDefaultProps, useKLoaderLogic } from '#toolkit/components/KLoader/KLoader.logic'

describe('KLoader Logic', () => {
	it('defines undefined default for optional label prop', () => {
		expect(KLoaderDefaultProps.label.default).toBeUndefined()
	})

	it('includes is-medium class by default', () => {
		const { loaderClasses } = useKLoaderLogic({})
		const classes = loaderClasses.value as any[]
		expect(classes).toContain('is-medium')
	})

	it('is-loading class is set when loading is true', () => {
		const { loaderClasses } = useKLoaderLogic({ loading: true })
		const classes = loaderClasses.value as any[]
		const loadingObj = classes.find(c => typeof c === 'object' && 'is-loading' in c)
		expect(loadingObj?.['is-loading']).toBe(true)
	})

	it('is-loading class is false when loading is false', () => {
		const { loaderClasses } = useKLoaderLogic({ loading: false })
		const classes = loaderClasses.value as any[]
		const loadingObj = classes.find(c => typeof c === 'object' && 'is-loading' in c)
		expect(loadingObj?.['is-loading']).toBe(false)
	})

	it('is-overlay class is set when overlay is true', () => {
		const { loaderClasses } = useKLoaderLogic({ overlay: true })
		const classes = loaderClasses.value as any[]
		const overlayObj = classes.find(c => typeof c === 'object' && 'is-overlay' in c)
		expect(overlayObj?.['is-overlay']).toBe(true)
	})

	it('includes is-small class for small size', () => {
		const { loaderClasses } = useKLoaderLogic({ size: 'small' })
		const classes = loaderClasses.value as any[]
		expect(classes).toContain('is-small')
	})

	it('includes is-large class for large size', () => {
		const { loaderClasses } = useKLoaderLogic({ size: 'large' })
		const classes = loaderClasses.value as any[]
		expect(classes).toContain('is-large')
	})
})
