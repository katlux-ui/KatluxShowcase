import { describe, it, expect, vi } from 'vitest'
import { TemplateResolver, useTemplateResolver } from '#toolkit/utils/TemplateResolver'

describe('TemplateResolver branch coverage', () => {
	it('resolveTemplate and setActiveTemplate handle string and array template names', () => {
		const tr = new TemplateResolver()
		tr.setActiveTemplate('default')
		const meta1 = tr.resolveTemplate('KButton')
		expect(meta1.componentName).toBe('KButton')
		expect(meta1.templateName).toBe('default')

		tr.setActiveTemplate(['custom', 'default'])
		const meta2 = tr.resolveTemplate('KButton')
		expect(meta2.componentName).toBe('KButton')
	})

	it('useTemplateResolver returns a TemplateResolver instance', () => {
		const tr = useTemplateResolver()
		expect(tr).toBeInstanceOf(TemplateResolver)
	})
})

