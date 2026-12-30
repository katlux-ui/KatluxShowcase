import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { PresetResolver, usePresetResolver } from '#toolkit/utils/PresetResolver'
import { setKatluxBridge, resetStandaloneKatluxState } from '#toolkit/composables/useKatluxContext'
import * as appMock from '#app'

describe('PresetResolver', () => {
  describe('PresetResolver Unit Tests', () => {
  	beforeEach(() => {
  		vi.restoreAllMocks()
  		resetStandaloneKatluxState()
  		setKatluxBridge({
  			useAppConfig: () => appMock.useAppConfig() as any,
  			useCookie: ((name: string) => appMock.useCookie(name)) as any,
  			useState: ((key?: string, init?: () => any) => appMock.useState(key || '', init)) as any,
  			useRuntimeConfig: () => appMock.useRuntimeConfig() as any
  		})
  	})

  	afterEach(() => {
  		setKatluxBridge(null)
  		resetStandaloneKatluxState()
  	})

  	it('initializes from appConfig when no cookie is set', () => {
  		vi.spyOn(appMock, 'useCookie').mockReturnValue({ value: '' } as any)
  		vi.spyOn(appMock, 'useAppConfig').mockReturnValue({
  			katluxToolkit: {
  				activePreset: 'default'
  			}
  		} as any)

  		const resolver = new PresetResolver()
  		expect(resolver.getActivePreset()).toBe('default')
  	})

  	it('initializes from cookie and synchronizes appConfig when cookie is present', () => {
  		const appConfigObj: any = {
  			katluxToolkit: {
  				activePreset: 'default'
  			}
  		}
  		vi.spyOn(appMock, 'useCookie').mockReturnValue({ value: 'modern' } as any)
  		vi.spyOn(appMock, 'useAppConfig').mockReturnValue(appConfigObj)

  		const resolver = new PresetResolver()
  		expect(resolver.getActivePreset()).toBe('modern')
  		expect(appConfigObj.katluxToolkit.activePreset).toBe('modern')
  	})

  	it('parses JSON stringified array preset from cookie', () => {
  		const appConfigObj: any = {
  			katluxToolkit: {
  				activePreset: 'default'
  			}
  		}
  		vi.spyOn(appMock, 'useCookie').mockReturnValue({ value: JSON.stringify(['dark', 'modern']) } as any)
  		vi.spyOn(appMock, 'useAppConfig').mockReturnValue(appConfigObj)

  		const resolver = new PresetResolver()
  		expect(resolver.getActivePreset()).toEqual(['dark', 'modern'])
  		expect(appConfigObj.katluxToolkit.activePreset).toEqual(['dark', 'modern'])
  	})

  	it('setActivePreset updates state, cookie, appConfig, and invalidates cache', () => {
  		const appConfigObj: any = {
  			katluxToolkit: {
  				activePreset: 'default'
  			}
  		}
  		const cookieObj = { value: 'default' }
  		const stateObj = { value: 'default' }

  		vi.spyOn(appMock, 'useCookie').mockReturnValue(cookieObj as any)
  		vi.spyOn(appMock, 'useAppConfig').mockReturnValue(appConfigObj)
  		vi.spyOn(appMock, 'useState').mockReturnValue(stateObj as any)

  		const resolver = new PresetResolver()
  		expect(resolver.getActivePreset()).toBe('default')

  		// Resolve a preset to populate cache
  		const meta1 = resolver.resolvePreset('KButton')
  		expect(meta1.hasCustomPreset).toBe(false)
  		expect(resolver.getCachedPresets()['default:KButton']).toBeDefined()

  		// Switch preset
  		resolver.setActivePreset('modern')
  		expect(resolver.getActivePreset()).toBe('modern')
  		expect(appConfigObj.katluxToolkit.activePreset).toBe('modern')
  		expect(stateObj.value).toBe('modern')
  		expect(cookieObj.value).toBe('modern')

  		// Cache must have been cleared
  		expect(resolver.getCachedPresets()['default:KButton']).toBeUndefined()

  		const meta2 = resolver.resolvePreset('KButton')
  		expect(meta2.hasCustomPreset).toBe(true)
  		expect(meta2.presetPath).toBe('~/presets/modern/KButton.pug')
  	})
  })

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
})
