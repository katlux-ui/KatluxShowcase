import { describe, it, expect, vi } from 'vitest'
import { TemplateResolver, useTemplateResolver } from '../utils/TemplateResolver'
import { useTemplate } from './useTemplate'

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
