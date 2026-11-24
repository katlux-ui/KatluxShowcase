import { describe, it, expect, vi } from 'vitest'
import { TemplateResolver, useTemplateResolver } from '#toolkit/utils/TemplateResolver'
import { PresetResolver } from '#toolkit/utils/PresetResolver'

describe('TemplateResolver & PresetResolver branch coverage', () => {
	it('TemplateResolver resolves array and string presets and sets active template', () => {
		const tr = new TemplateResolver()
		tr.setActiveTemplate(['custom', 'default'])
		const metaArr = tr.resolveTemplate('KButton')
		expect(metaArr.templateName).toBe('custom')
		expect(metaArr.hasCustomTemplate).toBe(true)

		tr.setActiveTemplate([])
		const metaEmpty = tr.resolveTemplate('KButton')
		expect(metaEmpty.templateName).toBe('default')

		tr.setActiveTemplate('')
		const metaStrEmpty = tr.resolveTemplate('KButton')
		expect(metaStrEmpty.templateName).toBe('default')
	})

	it('useTemplateResolver returns a TemplateResolver instance in test env', () => {
		const tr = useTemplateResolver()
		expect(tr).toBeInstanceOf(TemplateResolver)
	})

	it('PresetResolver caches resolved presets and handles default vs custom', () => {
		const pr = new PresetResolver()
		const def = pr.resolvePreset('KPanel')
		expect(def.hasCustomPreset).toBe(false)
		// Cached hit
		expect(pr.resolvePreset('KPanel')).toBe(def)

		pr.setActivePreset(['my-preset'])
		const custom = pr.resolvePreset('KPanel')
		expect(custom.hasCustomPreset).toBe(true)
		expect(custom.presetPath).toContain('my-preset/KPanel.pug')
	})
})

