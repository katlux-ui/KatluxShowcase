import { describe, it, expect } from 'vitest'
import { PresetResolver, usePresetResolver } from './PresetResolver'

describe('PresetResolver — branch coverage', () => {
	it('handles setActivePreset, clearCache, getCachedPresets, hasCustomPreset, and usePresetResolver', () => {
		const pr = new PresetResolver()
		pr.setActivePreset('default')
		expect(pr.getActivePreset()).toBe('default')

		pr.setActivePreset(['custom', 'default'])
		expect(pr.getActivePreset()).toEqual(['custom', 'default'])

		expect(pr.hasCustomPreset('KButton')).toBe(true)
		expect(Object.keys(pr.getCachedPresets()).length).toBeGreaterThan(0)

		pr.clearCache()
		expect(pr.getCachedPresets()).toEqual({})

		usePresetResolver()
	})
})
