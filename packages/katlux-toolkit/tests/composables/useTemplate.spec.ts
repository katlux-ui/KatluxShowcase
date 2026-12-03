import { describe, it, expect, vi } from 'vitest'
import { TemplateResolver, useTemplateResolver } from '#toolkit/utils/TemplateResolver'
import { useTemplate, useTemplateStyles } from '#toolkit/composables/useTemplate'
import * as TemplateResolverModule from '#toolkit/utils/TemplateResolver'

describe('useTemplate', () => {
  describe('useTemplate & TemplateResolver backward compatibility (Finding 1)', () => {
  	it('TemplateResolver exists and provides resolveTemplate and setActiveTemplate', () => {
  		const resolver = new TemplateResolver()
  		expect(typeof resolver.resolveTemplate).toBe('function')
  		expect(typeof resolver.setActiveTemplate).toBe('function')
  		expect(typeof resolver.clearCache).toBe('function')

  		const metadata = resolver.resolveTemplate('KButton')
  		expect(metadata.componentName).toBe('KButton')
  		expect(metadata.templateName).toBeDefined()
  		expect(typeof metadata.hasCustomTemplate).toBe('boolean')
  	})

  	it('useTemplate composable resolves template metadata without throwing errors', () => {
  		const mockResolver = new TemplateResolver()
  		vi.spyOn(mockResolver, 'resolveTemplate').mockReturnValue({
  			componentName: 'KButton',
  			templateName: 'default',
  			hasCustomTemplate: false,
  			hasCustomStyles: false
  		})

  		const { metadata, isCustomTemplate, templateName } = useTemplate({
  			componentName: 'KButton'
  		})

  		expect(metadata.value.componentName).toBe('KButton')
  		expect(templateName.value).toBe('default')
  		expect(isCustomTemplate.value).toBe(false)
  	})
  })

  describe('useTemplate & useTemplateStyles branch coverage', () => {
  	it('handles refreshTemplate success, error with fallbackToDefault=true, and fallbackToDefault=false', () => {
  		const mockResolver = {
  			resolveTemplate: vi.fn().mockReturnValue({
  				hasCustomTemplate: true,
  				templateName: 'custom',
  				hasCustomStyles: false,
  			}),
  			clearCache: vi.fn(),
  			setActiveTemplate: vi.fn(),
  		}
  		vi.spyOn(TemplateResolverModule, 'useTemplateResolver').mockReturnValue(mockResolver as any)

  		const t1 = useTemplate({ componentName: 'KButton' })
  		expect(t1.isCustomTemplate.value).toBe(true)
  		expect(t1.templateName.value).toBe('custom')
  		t1.refreshTemplate()
  		expect(mockResolver.clearCache).toHaveBeenCalled()

  		// Error with fallbackToDefault = true
  		mockResolver.resolveTemplate
  			.mockImplementationOnce(() => { throw new Error('boom') })
  			.mockReturnValueOnce({ hasCustomTemplate: false, templateName: 'default' })
  		;(globalThis as any).allowExpectedWarnings(() => t1.refreshTemplate())
  		expect(mockResolver.setActiveTemplate).toHaveBeenCalledWith('default')
  		expect(t1.error.value).toBeInstanceOf(Error)
  		expect(t1.isLoading.value).toBe(false)

  		// Error with fallbackToDefault = false
  		mockResolver.resolveTemplate.mockReturnValueOnce({ hasCustomTemplate: false, templateName: 'default' })
  		const t2 = useTemplate({ componentName: 'KInput', fallbackToDefault: false })
  		mockResolver.resolveTemplate.mockImplementationOnce(() => { throw new Error('boom2') })
  		;(globalThis as any).allowExpectedWarnings(() => t2.refreshTemplate())
  		expect(t2.error.value?.message).toBe('boom2')
  	})

  	it('handles useTemplateStyles with and without custom styles', async () => {
  		const mockResolver = {
  			resolveTemplate: vi
  				.fn()
  				.mockReturnValueOnce({ hasCustomStyles: false })
  				.mockReturnValueOnce({ hasCustomStyles: true, stylesPath: '/custom.scss' }),
  		}
  		vi.spyOn(TemplateResolverModule, 'useTemplateResolver').mockReturnValue(mockResolver as any)

  		const s1 = useTemplateStyles('KButton')
  		await s1.loadStyles()
  		expect(s1.isLoaded.value).toBe(true)

  		const s2 = useTemplateStyles('KPanel')
  		await s2.loadStyles()
  		expect(s2.isLoaded.value).toBe(true)
  	})
  })
})
